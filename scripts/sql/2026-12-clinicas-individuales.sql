-- Clínicas individuales (PR fix/clinicas-individuales).
-- Cada doctor registra sus propias clínicas (clinics.created_by) y solo usa las suyas.
-- Hasta ahora una clínica se podía compartir: "Unirme" (associateClinic) y crear con
-- un nombre que ya existía asociaban al doctor a la clínica de otro.
--
-- Lo aplica una persona, una vez, en el SQL Editor de Supabase: primero staging,
-- después producción, ANTES de deployar el código del PR (el código nuevo solo deja
-- usar las clínicas con created_by = el doctor). Se puede volver a correr: lo que ya
-- está separado no se toca.
--
-- ── Antes (solo lee): ¿hay clínicas compartidas? ─────────────────────────────────
--   select c.id, c.name, c.created_by, u.doctor_id
--   from clinics c join (
--     select clinic_id, doctor_id from doctor_clinics
--     union select clinic_id, doctor_id from medical_histories where clinic_id is not null
--     union select clinic_id, doctor_id from appointments
--   ) u on u.clinic_id = c.id
--   where u.doctor_id <> c.created_by;
--
--   -- y nombres repetidos de un mismo doctor (se unen en la más vieja):
--   select created_by, lower(regexp_replace(btrim(name), '\s+', ' ', 'g')) as nombre, count(*)
--   from clinics group by 1, 2 having count(*) > 1;
--
-- Si las dos no devuelven filas, este script solo agrega el índice único.
--
-- ── Qué hace ─────────────────────────────────────────────────────────────────────
-- 1. Copia de respaldo en el schema migration_backup (no lo expone la API de Supabase).
-- 2. Normaliza los nombres (sin espacios al principio, al final ni repetidos).
-- 3. Por cada doctor que usa la clínica de otro (doctor_clinics, sus historias o sus
--    citas): le crea su propia copia (mismo nombre, dirección y teléfono), o usa la
--    suya si ya tiene una con ese nombre, y pasa a esa copia SUS historias y SUS citas.
--    Las historias guardan la clínica de quien las creó (medical_histories.doctor_id);
--    las citas, la del doctor de la cita.
-- 4. doctor_clinics queda con una sola fila por clínica: la de su dueño.
-- 5. Si un doctor tiene dos clínicas con el mismo nombre, las une en la más vieja.
-- 6. Índice único (created_by, lower(name)): un doctor no repite nombres.
--
-- ── Comprobar después ────────────────────────────────────────────────────────────
--   -- las dos consultas de "Antes" no devuelven filas, y:
--   select kind, count(*) from migration_backup.clinic_split_20261218 group by kind;
--
-- ── Para deshacer ────────────────────────────────────────────────────────────────
--   scripts/sql/2026-12-clinicas-individuales-rollback.sql (solo justo después: las
--   historias y citas vuelven a la clínica que tenían antes de este script).

begin;

create schema if not exists migration_backup;

create table if not exists migration_backup.clinics_20261218 as select * from public.clinics;
create table if not exists migration_backup.doctor_clinics_20261218 as select * from public.doctor_clinics;
create table if not exists migration_backup.history_clinics_20261218 as
  select id, clinic_id from public.medical_histories where clinic_id is not null;
create table if not exists migration_backup.appointment_clinics_20261218 as
  select id, clinic_id from public.appointments;
create table if not exists migration_backup.clinic_split_20261218 (
  kind text not null,            -- 'copy' (copia nueva), 'reuse' (ya tenía una suya), 'merge' (nombre repetido)
  old_clinic_id uuid not null,
  new_clinic_id uuid not null,
  doctor_id uuid not null,
  at timestamptz not null default now()
);

-- 2. Nombres normalizados, igual que normalizeClinicName() en src/lib/clinic-rules.ts.
update public.clinics
set name = regexp_replace(btrim(name), '\s+', ' ', 'g')
where name <> regexp_replace(btrim(name), '\s+', ' ', 'g');

do $$
declare
  r record;
  target uuid;
begin
  -- 3. Cada (clínica, doctor que no es su dueño).
  for r in
    select distinct c.id as clinic_id, u.doctor_id, c.name, c.address, c.phone
    from public.clinics c
    join (
      select clinic_id, doctor_id from public.doctor_clinics
      union select clinic_id, doctor_id from public.medical_histories where clinic_id is not null
      union select clinic_id, doctor_id from public.appointments
    ) u on u.clinic_id = c.id
    where u.doctor_id <> c.created_by
    order by c.id, u.doctor_id
  loop
    select id into target
    from public.clinics
    where created_by = r.doctor_id and lower(name) = lower(r.name)
    order by created_at, id
    limit 1;

    if target is null then
      insert into public.clinics (name, address, phone, created_by)
      values (r.name, r.address, r.phone, r.doctor_id)
      returning id into target;
      insert into migration_backup.clinic_split_20261218 (kind, old_clinic_id, new_clinic_id, doctor_id)
      values ('copy', r.clinic_id, target, r.doctor_id);
    else
      insert into migration_backup.clinic_split_20261218 (kind, old_clinic_id, new_clinic_id, doctor_id)
      values ('reuse', r.clinic_id, target, r.doctor_id);
    end if;

    update public.medical_histories set clinic_id = target
    where clinic_id = r.clinic_id and doctor_id = r.doctor_id;
    update public.appointments set clinic_id = target
    where clinic_id = r.clinic_id and doctor_id = r.doctor_id;
    delete from public.doctor_clinics where clinic_id = r.clinic_id and doctor_id = r.doctor_id;
    insert into public.doctor_clinics (doctor_id, clinic_id) values (r.doctor_id, target)
    on conflict do nothing;
  end loop;

  -- 5. Nombres repetidos de un mismo doctor: todo pasa a la más vieja y se borran las otras.
  for r in
    select c.id as clinic_id, c.created_by as doctor_id, k.keep_id
    from public.clinics c
    join (
      select distinct on (created_by, lower(name)) created_by, lower(name) as lname, id as keep_id
      from public.clinics
      order by created_by, lower(name), created_at, id
    ) k on k.created_by = c.created_by and k.lname = lower(c.name)
    where c.id <> k.keep_id
  loop
    update public.medical_histories set clinic_id = r.keep_id where clinic_id = r.clinic_id;
    update public.appointments set clinic_id = r.keep_id where clinic_id = r.clinic_id;
    delete from public.doctor_clinics where clinic_id = r.clinic_id;
    delete from public.clinics where id = r.clinic_id;
    insert into migration_backup.clinic_split_20261218 (kind, old_clinic_id, new_clinic_id, doctor_id)
    values ('merge', r.clinic_id, r.keep_id, r.doctor_id);
  end loop;
end $$;

-- 4. El dueño siempre tiene su fila en doctor_clinics (la leen partes viejas del código).
insert into public.doctor_clinics (doctor_id, clinic_id)
select created_by, id from public.clinics
on conflict do nothing;

-- 6. Un doctor no repite nombres (mismo índice que doc/schema.sql).
create unique index if not exists "clinics_created_by_name_key" on public.clinics (created_by, lower(name));

commit;
