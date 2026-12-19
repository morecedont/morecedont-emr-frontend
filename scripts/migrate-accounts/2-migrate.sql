-- Paso 2 de la migración de cuentas: Supabase Auth → Better Auth.
--
-- Lo aplica una persona, en el SQL Editor de Supabase (o con psql), en el momento del
-- corte: justo antes de publicar la versión con Better Auth. Ver README.md.
--
-- Qué hace, todo en una transacción (si algo falla, no queda nada a medias):
--   1. Crea las tablas de Better Auth, rate_limit y audit_log si no existen.
--   2. Pasa los teléfonos de profiles a formato internacional y crea profiles_phone_key.
--   3. Revisa lo que frena (perfil sin cuenta, correos distintos o repetidos, cuentas
--      borradas o bloqueadas, teléfonos inválidos o repetidos) y se detiene si hay algo.
--   4. Copia cada cuenta con su mismo id y su hash bcrypt: "user" + account "credential".
--      Todos con email_verified = true y sin 2FA (lo configuran en su primer login).
--   5. Cambia profiles_id_fkey para que apunte a "user" en vez de auth.users.
--
-- Qué NO hace: no borra ni cambia auth.users (queda para volver atrás con rollback.sql),
-- ni toca pacientes, historias o archivos. Las sesiones de Supabase dejan de servir:
-- todos vuelven a iniciar sesión.
--
-- Se puede correr más de una vez: lo ya copiado no se duplica.

BEGIN;

-- Que nadie se registre mientras se copia.
LOCK TABLE public.profiles IN SHARE ROW EXCLUSIVE MODE;

-- ── 1. Tablas nuevas (mismas definiciones que doc/schema.sql) ────────────────
CREATE TABLE IF NOT EXISTS "user" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "email_verified" BOOLEAN NOT NULL DEFAULT false,
    "two_factor_enabled" BOOLEAN DEFAULT false,
    "image" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT "user_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "user_email_key" ON "user"("email");

CREATE TABLE IF NOT EXISTS "session" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "token" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    "ip_address" TEXT,
    "user_agent" TEXT,
    "user_id" UUID NOT NULL,
    CONSTRAINT "session_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "session_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "session_token_key" ON "session"("token");
CREATE INDEX IF NOT EXISTS "session_user_id_idx" ON "session"("user_id");

CREATE TABLE IF NOT EXISTS "account" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "account_id" TEXT NOT NULL,
    "provider_id" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "access_token" TEXT,
    "refresh_token" TEXT,
    "id_token" TEXT,
    "access_token_expires_at" TIMESTAMPTZ(6),
    "refresh_token_expires_at" TIMESTAMPTZ(6),
    "scope" TEXT,
    "password" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT "account_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "account_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "account_user_id_idx" ON "account"("user_id");

CREATE TABLE IF NOT EXISTS "verification" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT "verification_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "verification_identifier_idx" ON "verification"("identifier");

CREATE TABLE IF NOT EXISTS "two_factor" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "secret" TEXT NOT NULL,
    "backup_codes" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "verified" BOOLEAN DEFAULT true,
    "failed_verification_count" INTEGER DEFAULT 0,
    "locked_until" TIMESTAMPTZ(6),
    CONSTRAINT "two_factor_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "two_factor_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "two_factor_secret_idx" ON "two_factor"("secret");
CREATE INDEX IF NOT EXISTS "two_factor_user_id_idx" ON "two_factor"("user_id");

CREATE TABLE IF NOT EXISTS "rate_limit" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "reset_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "rate_limit_pkey" PRIMARY KEY ("key")
);
CREATE INDEX IF NOT EXISTS "rate_limit_reset_at_idx" ON "rate_limit"("reset_at");

CREATE TABLE IF NOT EXISTS "audit_log" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "actor_id" UUID,
    "action" TEXT NOT NULL,
    "target_id" UUID,
    "metadata" JSONB,
    "ip" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "audit_log_actor_id_created_at_idx" ON "audit_log"("actor_id", "created_at");
CREATE INDEX IF NOT EXISTS "audit_log_target_id_created_at_idx" ON "audit_log"("target_id", "created_at");
CREATE INDEX IF NOT EXISTS "audit_log_action_created_at_idx" ON "audit_log"("action", "created_at");

-- RLS activo y sin políticas, como en doc/schema.sql.
ALTER TABLE "user" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "session" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "account" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "verification" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "two_factor" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "rate_limit" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "audit_log" ENABLE ROW LEVEL SECURITY;

-- ── 2 y 3. Revisiones que frenan, y teléfonos ────────────────────────────────
-- Misma función que en 1-precheck.sql.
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

DO $check$
DECLARE
  n integer;
BEGIN
  SELECT count(*) INTO n FROM public.profiles p
  WHERE NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = p.id)
    AND NOT EXISTS (SELECT 1 FROM "user" x WHERE x.id = p.id);
  IF n > 0 THEN RAISE EXCEPTION 'Migración detenida: % perfiles sin cuenta en auth.users (ver 1-precheck.sql)', n; END IF;

  SELECT count(*) INTO n FROM public.profiles p JOIN auth.users u ON u.id = p.id
  WHERE lower(btrim(p.email)) IS DISTINCT FROM lower(btrim(u.email));
  IF n > 0 THEN RAISE EXCEPTION 'Migración detenida: % perfiles con un correo distinto al de auth.users', n; END IF;

  SELECT count(*) INTO n FROM (
    SELECT lower(btrim(u.email)) FROM public.profiles p JOIN auth.users u ON u.id = p.id
    GROUP BY 1 HAVING count(*) > 1) d;
  IF n > 0 THEN RAISE EXCEPTION 'Migración detenida: % correos repetidos sin distinguir mayúsculas', n; END IF;

  SELECT count(*) INTO n FROM public.profiles p JOIN auth.users u ON u.id = p.id
  WHERE u.deleted_at IS NOT NULL OR u.banned_until > now();
  IF n > 0 THEN RAISE EXCEPTION 'Migración detenida: % cuentas borradas o bloqueadas en Supabase Auth', n; END IF;

  -- Un correo que ya está en "user" con otro id (alguien que se registró con Better Auth).
  SELECT count(*) INTO n FROM public.profiles p JOIN auth.users u ON u.id = p.id
  JOIN "user" x ON x.email = lower(btrim(u.email)) AND x.id <> p.id;
  IF n > 0 THEN RAISE EXCEPTION 'Migración detenida: % correos ya existen en "user" con otro id', n; END IF;

  SELECT count(*) INTO n FROM public.profiles WHERE pg_temp.e164(phone) = 'INVALID';
  IF n > 0 THEN RAISE EXCEPTION 'Migración detenida: % teléfonos no se pueden pasar a formato internacional', n; END IF;

  SELECT count(*) INTO n FROM (
    SELECT pg_temp.e164(phone) FROM public.profiles WHERE phone IS NOT NULL AND btrim(phone) <> ''
    GROUP BY 1 HAVING count(*) > 1) d;
  IF n > 0 THEN RAISE EXCEPTION 'Migración detenida: % teléfonos repetidos en formato internacional', n; END IF;
END
$check$;

UPDATE public.profiles SET phone = pg_temp.e164(phone)
WHERE phone IS DISTINCT FROM pg_temp.e164(phone);

CREATE UNIQUE INDEX IF NOT EXISTS "profiles_phone_key" ON public.profiles("phone");

-- ── 4. Copiar las cuentas ────────────────────────────────────────────────────
INSERT INTO "user" (id, name, email, email_verified, two_factor_enabled, created_at, updated_at)
SELECT p.id, p.full_name, lower(btrim(u.email)), true, false,
       coalesce(u.created_at, p.created_at, now()), now()
FROM public.profiles p
JOIN auth.users u ON u.id = p.id
ON CONFLICT (id) DO NOTHING;

-- Solo las contraseñas bcrypt (las de Supabase). Sin contraseña, la cuenta entra con
-- "Olvidé mi contraseña": Better Auth crea la cuenta "credential" al restablecerla.
INSERT INTO "account" (account_id, provider_id, user_id, password, created_at, updated_at)
SELECT p.id::text, 'credential', p.id, u.encrypted_password, coalesce(u.created_at, now()), now()
FROM public.profiles p
JOIN auth.users u ON u.id = p.id
WHERE u.encrypted_password ~ '^\$2[aby]\$'
  AND NOT EXISTS (
    SELECT 1 FROM "account" a WHERE a.user_id = p.id AND a.provider_id = 'credential');

-- ── 5. El perfil pasa a colgar de "user" ─────────────────────────────────────
-- Se borra cualquier FK de profiles.id hacia auth.users, se llame como se llame.
DO $fk$
DECLARE
  c record;
BEGIN
  FOR c IN
    SELECT conname FROM pg_constraint
    WHERE conrelid = 'public.profiles'::regclass AND contype = 'f'
      AND (confrelid = 'auth.users'::regclass OR conname = 'profiles_id_fkey')
  LOOP
    EXECUTE format('ALTER TABLE public.profiles DROP CONSTRAINT %I', c.conname);
  END LOOP;
END
$fk$;

ALTER TABLE public.profiles ADD CONSTRAINT "profiles_id_fkey"
  FOREIGN KEY ("id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- ── Control final ────────────────────────────────────────────────────────────
DO $final$
DECLARE
  profiles_n integer;
  users_n integer;
  passwords_n integer;
BEGIN
  SELECT count(*) INTO profiles_n FROM public.profiles;
  SELECT count(*) INTO users_n FROM public.profiles p JOIN "user" x ON x.id = p.id;
  SELECT count(*) INTO passwords_n FROM "account" WHERE provider_id = 'credential';
  IF users_n <> profiles_n THEN
    RAISE EXCEPTION 'Migración detenida: % perfiles y % cuentas en "user"', profiles_n, users_n;
  END IF;
  RAISE NOTICE 'Listo: % perfiles con su cuenta en "user"; % con contraseña.', users_n, passwords_n;
END
$final$;

COMMIT;
