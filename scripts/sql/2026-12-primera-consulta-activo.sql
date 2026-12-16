-- Pacientes trabados en "Primera consulta" (PR fix/primera-consulta-activo).
-- Desde este cambio, confirmar la primera historia pasa al paciente a activo.
-- Los que ya tenían una historia confirmada antes del cambio siguen en
-- pending_first_visit: este UPDATE los pasa a activo. No cambia el schema.
-- Lo aplica una persona, una vez, en el SQL Editor de Supabase (staging y
-- después producción), después de deployar el código. Se puede correr de nuevo
-- sin efecto.
--
-- Ver cuántos son antes de aplicarlo:
--   select count(*) from public.patients p
--   where p.status = 'pending_first_visit'
--     and exists (select 1 from public.medical_histories h
--                 where h.patient_id = p.id and h.status = 'active');

begin;

update public.patients p
set status = 'active'
where p.status = 'pending_first_visit'
  and exists (
    select 1 from public.medical_histories h
    where h.patient_id = p.id and h.status = 'active'
  );

commit;
