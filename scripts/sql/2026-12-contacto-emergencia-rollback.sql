-- Deshace 2026-12-contacto-emergencia.sql. Primero hay que volver a deployar el
-- código anterior. OJO: borra los contactos creados o editados en la ficha
-- después del cambio (los de medical_histories quedan como estaban).

begin;

alter table public.patients
  drop column if exists emergency_contact_name,
  drop column if exists emergency_contact_relation,
  drop column if exists emergency_contact_phone;

commit;
