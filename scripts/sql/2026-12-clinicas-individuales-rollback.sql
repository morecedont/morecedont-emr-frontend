-- Deshace scripts/sql/2026-12-clinicas-individuales.sql con su copia de respaldo
-- (schema migration_backup). Lo aplica una persona, y solo justo después del script:
-- las historias y citas que ya existían vuelven a la clínica que tenían antes, aunque
-- alguien la haya cambiado después. Lo creado después del script no se toca, y una
-- copia que ya usa una historia o cita nueva no se borra.
--
-- Comprobar después: las consultas de "Antes" del script vuelven a dar lo de antes.
-- Cuando ya no haga falta: drop schema migration_backup cascade;

begin;

drop index if exists public."clinics_created_by_name_key";

-- Las clínicas que el script unió (y borró) vuelven, y los nombres, como estaban.
insert into public.clinics
select b.* from migration_backup.clinics_20261218 b
where not exists (select 1 from public.clinics c where c.id = b.id);
update public.clinics c set name = b.name
from migration_backup.clinics_20261218 b
where b.id = c.id and c.name <> b.name;

update public.medical_histories h set clinic_id = b.clinic_id
from migration_backup.history_clinics_20261218 b
where b.id = h.id and h.clinic_id is distinct from b.clinic_id;
update public.appointments a set clinic_id = b.clinic_id
from migration_backup.appointment_clinics_20261218 b
where b.id = a.id and a.clinic_id is distinct from b.clinic_id;

delete from public.doctor_clinics
where clinic_id in (select new_clinic_id from migration_backup.clinic_split_20261218 where kind = 'copy');
insert into public.doctor_clinics select * from migration_backup.doctor_clinics_20261218
on conflict do nothing;

delete from public.clinics c
where c.id in (select new_clinic_id from migration_backup.clinic_split_20261218 where kind = 'copy')
  and not exists (select 1 from public.medical_histories h where h.clinic_id = c.id)
  and not exists (select 1 from public.appointments a where a.clinic_id = c.id);

commit;
