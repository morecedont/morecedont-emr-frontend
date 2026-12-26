-- El contacto de emergencia pasa de la historia clínica a la ficha del paciente
-- (rama feat/rediseno-formulario-paciente). Lo aplica una persona, una vez, en el
-- SQL Editor de Supabase: primero staging, después producción, ANTES de deployar
-- el código (si el código llega antes, la ficha y la edición del paciente fallan).
--
-- Qué hace:
--   1. Agrega tres columnas a patients: nombre, parentesco y teléfono.
--   2. Copia a cada paciente el contacto de su historia más reciente que tenga
--      uno. Estaba guardado como "nombre | teléfono". El parentesco queda vacío.
--   No borra ni cambia nada en medical_histories.
--
-- Cuántos pacientes van a recibir un contacto (antes de aplicarlo):
--   select count(distinct patient_id) from public.medical_histories
--   where nullif(trim(emergency_contact), '') is not null;
--
-- Solo llena pacientes que todavía no tienen contacto. Se corre una vez: si se
-- repite después del deploy, puede reponer un contacto que un doctor borró.
--
-- Rollback: 2026-12-contacto-emergencia-rollback.sql

begin;

alter table public.patients
  add column if not exists emergency_contact_name text,
  add column if not exists emergency_contact_relation text,
  add column if not exists emergency_contact_phone text;

with latest as (
  select distinct on (patient_id) patient_id, emergency_contact
  from public.medical_histories
  where nullif(trim(emergency_contact), '') is not null
  order by patient_id, created_at desc
)
update public.patients p
set emergency_contact_name = nullif(trim(split_part(latest.emergency_contact, ' | ', 1)), ''),
    emergency_contact_phone = nullif(trim(split_part(latest.emergency_contact, ' | ', 2)), '')
from latest
where p.id = latest.patient_id
  and p.emergency_contact_name is null
  and p.emergency_contact_phone is null;

commit;
