-- Volver atrás la migración de cuentas (2-migrate.sql): profiles vuelve a colgar de
-- auth.users, para volver a publicar la versión con Supabase Auth.
--
-- Lo aplica una persona, y solo junto con volver a la versión anterior de la app.
-- No borra las tablas ni las filas de Better Auth: si se vuelve a migrar después,
-- 2-migrate.sql reusa lo ya copiado. Los teléfonos quedan en formato internacional.
--
-- Se detiene si hay perfiles creados con Better Auth que no existen en auth.users
-- (alguien se registró después del corte): hay que decidir a mano qué hacer con ellos.

BEGIN;

LOCK TABLE public.profiles IN SHARE ROW EXCLUSIVE MODE;

DO $check$
DECLARE
  n integer;
BEGIN
  SELECT count(*) INTO n FROM public.profiles p
  WHERE NOT EXISTS (SELECT 1 FROM auth.users u WHERE u.id = p.id);
  IF n > 0 THEN
    RAISE EXCEPTION 'Rollback detenido: % perfiles no tienen cuenta en auth.users (registrados con Better Auth)', n;
  END IF;
END
$check$;

ALTER TABLE public.profiles DROP CONSTRAINT IF EXISTS "profiles_id_fkey";
ALTER TABLE public.profiles ADD CONSTRAINT "profiles_id_fkey"
  FOREIGN KEY ("id") REFERENCES auth.users("id") ON DELETE CASCADE ON UPDATE NO ACTION;

COMMIT;
