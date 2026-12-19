-- Acceso compartido a pacientes (PR feat/patient-access).
-- Lo aplica una persona, una vez, en el SQL Editor de Supabase: primero staging,
-- después producción, ANTES de mergear o deployar el código que usa la tabla.
-- Es el mismo DDL que doc/schema.sql. Solo crea una tabla nueva: no toca datos.
-- Si la tabla ya existe, falla en los ALTER ... ADD CONSTRAINT y no cambia nada
-- (está en una transacción).
--
-- Comprobar después:
--   select count(*) from public.patient_access;   -- 0
--
-- Para deshacer (borra los accesos que se hayan dado):
--   drop table if exists public.patient_access;

begin;

CREATE TABLE IF NOT EXISTS "patient_access" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "patient_id" UUID NOT NULL,
    "doctor_id" UUID NOT NULL,
    "level" TEXT NOT NULL,
    "granted_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT "patient_access_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "patient_access_level_check" CHECK ("level" IN ('view', 'edit'))
);
CREATE UNIQUE INDEX IF NOT EXISTS "patient_access_patient_id_doctor_id_key" ON "patient_access"("patient_id", "doctor_id");
CREATE INDEX IF NOT EXISTS "idx_patient_access_doctor" ON "patient_access"("doctor_id");
ALTER TABLE "patient_access" ADD CONSTRAINT "patient_access_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "patient_access" ADD CONSTRAINT "patient_access_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "patient_access" ADD CONSTRAINT "patient_access_granted_by_fkey" FOREIGN KEY ("granted_by") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "patient_access" ENABLE ROW LEVEL SECURITY;

commit;
