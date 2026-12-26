-- Estado "suspended" en profiles.status (PR feat/suspender-cuenta).
-- Un admin suspende una cuenta activa (suspendDoctor) y la reactiva
-- (reactivateDoctor). El CHECK de profiles.status solo aceptaba pending, active y
-- rejected: este script lo cambia para aceptar también suspended. No toca datos.
--
-- Lo aplica una persona en el SQL Editor de Supabase, ANTES de deployar el código
-- (si el código llega primero, suspender devuelve un error y no cambia nada).
-- Primero staging, después producción. Se puede correr de nuevo sin efecto.
-- Rollback: 2026-12-estado-suspendido-rollback.sql.

begin;

alter table public.profiles drop constraint if exists profiles_status_check;
alter table public.profiles add constraint profiles_status_check
  check (status = any (array['pending'::text, 'active'::text, 'rejected'::text, 'suspended'::text]));

commit;

-- Comprobar:
--   select pg_get_constraintdef(oid) from pg_constraint where conname = 'profiles_status_check';
