-- Conexión rota de Google Calendar (rediseño 03 · Agenda).
-- Lo aplica una persona, una vez, en el SQL Editor de Supabase: primero staging,
-- después producción, ANTES de deployar el código que lee la columna (si el código
-- llega antes, la Agenda falla al leer doctor_google_tokens).
--
-- Qué hace:
--   Agrega doctor_google_tokens.broken_at (fecha en que Google dejó de aceptar el
--   permiso). NULL = conexión sana. Con esto, un `invalid_grant` ya no borra la fila:
--   la deja marcada, y la Agenda muestra "Se perdió la conexión" con "Reconectar".
--   No toca ningún dato existente: todas las filas quedan con NULL.
--
-- Comprobar después (tiene que devolver 0 filas rotas y el mismo total que antes):
--   select count(*) as total, count(broken_at) as rotas from public.doctor_google_tokens;
--
-- Para deshacer (antes de deployar nada que dependa de la columna):
--   alter table public.doctor_google_tokens drop column if exists broken_at;

ALTER TABLE "public"."doctor_google_tokens"
  ADD COLUMN IF NOT EXISTS "broken_at" TIMESTAMPTZ(6);
