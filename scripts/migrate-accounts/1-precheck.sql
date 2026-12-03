-- Paso 1 de la migración de cuentas: revisión, SOLO LECTURA.
--
-- Muestra qué va a pasar con cada cuenta antes de correr 2-migrate.sql. No cambia
-- nada: la función pg_temp.e164 desaparece al cerrar la sesión.
-- Se corre en el SQL Editor de Supabase (o con psql) sobre la base que se va a migrar.
--
-- Si alguna fila con resultado "FRENA" tiene cantidad > 0, 2-migrate.sql se detiene
-- sin cambiar nada. Hay que resolverlas a mano primero (ver README.md).

-- Teléfono a formato internacional E.164 (+584121234567). Devuelve 'INVALID' si no
-- se puede deducir. Misma función que en 2-migrate.sql.
CREATE OR REPLACE FUNCTION pg_temp.e164(phone text) RETURNS text
LANGUAGE sql IMMUTABLE AS $fn$
  SELECT CASE
    WHEN phone IS NULL OR btrim(phone) = '' THEN NULL
    WHEN raw ~ '^\+[1-9][0-9]{7,14}$' THEN raw
    WHEN digits ~ '^00[1-9][0-9]{7,14}$' AND raw !~ '^\+' THEN '+' || substr(digits, 3)
    WHEN digits ~ '^58[24][0-9]{9}$' AND raw !~ '^\+' THEN '+' || digits
    WHEN digits ~ '^0[24][0-9]{9}$' AND raw !~ '^\+' THEN '+58' || substr(digits, 2)
    WHEN digits ~ '^[24][0-9]{9}$' AND raw !~ '^\+' THEN '+58' || digits
    ELSE 'INVALID'
  END
  FROM (SELECT regexp_replace(btrim(phone), '[[:space:]().-]', '', 'g') AS raw,
               regexp_replace(phone, '[^0-9]', '', 'g') AS digits) s
$fn$;

WITH
p AS (
  SELECT p.id, p.email AS profile_email, p.phone, pg_temp.e164(p.phone) AS phone_new,
         u.id AS auth_id, u.email AS auth_email, u.encrypted_password,
         u.email_confirmed_at, u.deleted_at, u.banned_until
  FROM public.profiles p
  LEFT JOIN auth.users u ON u.id = p.id
),
checks AS (
  SELECT 1 AS n, 'Perfiles en total' AS control, 'info' AS resultado,
         count(*) AS cantidad, NULL::uuid[] AS ids FROM p
  UNION ALL
  SELECT 2, 'Se migran (perfil + cuenta de Supabase Auth)', 'info',
         count(*), NULL FROM p WHERE auth_id IS NOT NULL
  UNION ALL
  SELECT 3, 'Perfil sin cuenta en auth.users', 'FRENA',
         count(*), (array_agg(id))[1:20] FROM p WHERE auth_id IS NULL
  UNION ALL
  SELECT 4, 'Correo distinto entre el perfil y auth.users', 'FRENA',
         count(*), (array_agg(id))[1:20] FROM p
  WHERE auth_id IS NOT NULL AND lower(btrim(profile_email)) IS DISTINCT FROM lower(btrim(auth_email))
  UNION ALL
  SELECT 5, 'Correo repetido (sin distinguir mayúsculas)', 'FRENA',
         count(*), (array_agg(id))[1:20] FROM p
  WHERE lower(btrim(auth_email)) IN (
    SELECT lower(btrim(auth_email)) FROM p WHERE auth_id IS NOT NULL
    GROUP BY 1 HAVING count(*) > 1)
  UNION ALL
  SELECT 6, 'Cuenta borrada o bloqueada en Supabase Auth', 'FRENA',
         count(*), (array_agg(id))[1:20] FROM p
  WHERE deleted_at IS NOT NULL OR banned_until > now()
  UNION ALL
  SELECT 7, 'Teléfono que no se puede pasar a formato internacional', 'FRENA',
         count(*), (array_agg(id))[1:20] FROM p WHERE phone_new = 'INVALID'
  UNION ALL
  SELECT 8, 'Teléfono repetido (ya en formato internacional)', 'FRENA',
         count(*), (array_agg(id))[1:20] FROM p
  WHERE phone_new IN (
    SELECT phone_new FROM p WHERE phone_new IS NOT NULL AND phone_new <> 'INVALID'
    GROUP BY 1 HAVING count(*) > 1)
  UNION ALL
  SELECT 9, 'Teléfono que cambia de formato', 'aviso',
         count(*), (array_agg(id))[1:20] FROM p
  WHERE phone_new IS DISTINCT FROM phone AND phone_new <> 'INVALID'
  UNION ALL
  SELECT 10, 'Sin contraseña bcrypt: entran con "Olvidé mi contraseña"', 'aviso',
         count(*), (array_agg(id))[1:20] FROM p
  WHERE auth_id IS NOT NULL AND coalesce(encrypted_password, '') !~ '^\$2[aby]\$'
  UNION ALL
  SELECT 11, 'Correo sin confirmar en Supabase (se migra como confirmado)', 'aviso',
         count(*), (array_agg(id))[1:20] FROM p
  WHERE auth_id IS NOT NULL AND email_confirmed_at IS NULL
  UNION ALL
  SELECT 12, 'Cuentas de auth.users sin perfil (no se migran)', 'info',
         (SELECT count(*) FROM auth.users u WHERE NOT EXISTS (SELECT 1 FROM public.profiles x WHERE x.id = u.id)),
         NULL
)
SELECT control, resultado, cantidad, ids AS primeros_ids
FROM checks
ORDER BY n;
