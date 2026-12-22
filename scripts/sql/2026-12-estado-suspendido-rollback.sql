-- Rollback de 2026-12-estado-suspendido.sql: vuelve el CHECK de profiles.status a
-- pending, active y rejected. Falla (y no cambia nada) si queda alguna cuenta
-- suspendida: primero hay que reactivarlas desde /solicitudes o decidir qué hacer
-- con cada una. Lo aplica una persona en el SQL Editor de Supabase.

begin;

do $$
begin
  if exists (select 1 from public.profiles where status = 'suspended') then
    raise exception 'Hay cuentas suspendidas: reactívalas antes del rollback.';
  end if;
end $$;

alter table public.profiles drop constraint if exists profiles_status_check;
alter table public.profiles add constraint profiles_status_check
  check (status = any (array['pending'::text, 'active'::text, 'rejected'::text]));

commit;
