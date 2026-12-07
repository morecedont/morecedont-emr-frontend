-- Alivio del dolor con varias opciones (PR fix/pain-relief-multiple).
-- Lo aplica una persona, una vez, en el SQL Editor de Supabase: primero staging,
-- después producción, ANTES de deployar el código que lee la columna como lista
-- (si el código llega antes, la pestaña de endodoncia y su edición fallan al leer).
--
-- Qué hace:
--   1. Agrega 'sweet' al enum pain_relief si falta (producción ya lo tiene).
--   2. Pasa endodontics.pain_relief de un valor a una lista (pain_relief[]):
--      NULL queda como lista vacía y un valor queda como lista de un elemento.
--      No se pierde ningún dato.
--
-- Comprobar antes y después (los dos números tienen que coincidir):
--   antes:   select count(*) from public.endodontics where pain_relief is not null;
--   después: select count(*) from public.endodontics where cardinality(pain_relief) > 0;
--
-- Para deshacer (si un registro tiene más de una opción, queda solo la primera):
--   alter table public.endodontics alter column pain_relief drop not null;
--   alter table public.endodontics alter column pain_relief drop default;
--   alter table public.endodontics alter column pain_relief type pain_relief using pain_relief[1];

-- Va fuera de la transacción: un valor nuevo de enum no se puede usar en la misma
-- transacción en la que se agrega.
ALTER TYPE "pain_relief" ADD VALUE IF NOT EXISTS 'sweet' AFTER 'heat';

-- Si la columna ya es una lista (el script ya se corrió), no hace nada: convertirla
-- otra vez anidaría las listas.
DO $$
BEGIN
  IF (SELECT data_type FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'endodontics' AND column_name = 'pain_relief') <> 'ARRAY' THEN
    ALTER TABLE "endodontics"
      ALTER COLUMN "pain_relief" TYPE "pain_relief"[]
      USING (CASE WHEN "pain_relief" IS NULL THEN ARRAY[]::"pain_relief"[] ELSE ARRAY["pain_relief"] END);
    ALTER TABLE "endodontics" ALTER COLUMN "pain_relief" SET DEFAULT ARRAY[]::"pain_relief"[];
    ALTER TABLE "endodontics" ALTER COLUMN "pain_relief" SET NOT NULL;
  END IF;
END $$;
