-- Precios por autor (rama feat/presupuesto-pdf).
-- Cada tratamiento del plan y cada pago guarda quién lo escribió (created_by). Los
-- montos (costo, abono, saldo) los ve solo su autor: no se comparten con el acceso
-- compartido ni con el doctor anterior o el nuevo de un traspaso.
--
-- Lo aplica una persona, una vez, en el SQL Editor de Supabase, ANTES de deployar el
-- código que usa la columna. Es el mismo DDL que doc/schema.sql. Está en una
-- transacción: si algo falla, no cambia nada.
--
-- Datos que ya existen (hasta hoy no se guardaba el autor):
--   - Tratamientos: el doctor que creó la historia (medical_histories.doctor_id).
--   - Pagos: el doctor que era dueño del paciente el día que se registró el pago,
--     según patient_transfers (después de un traspaso, solo el dueño nuevo cobraba).
--
-- Comprobar después (los dos en 0):
--   select count(*) from public.treatment_items where created_by is null;
--   select count(*) from public.treatment_payments where created_by is null;
--
-- Para deshacer: scripts/sql/2026-12-precios-por-autor-rollback.sql

begin;

-- ── Tratamientos ────────────────────────────────────────────────────────────────
ALTER TABLE "treatment_items" ADD COLUMN IF NOT EXISTS "created_by" UUID;

UPDATE "treatment_items" ti
SET "created_by" = mh."doctor_id"
FROM "medical_histories" mh
WHERE mh."id" = ti."medical_history_id" AND ti."created_by" IS NULL;

ALTER TABLE "treatment_items" ALTER COLUMN "created_by" SET NOT NULL;
ALTER TABLE "treatment_items" ADD CONSTRAINT "treatment_items_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "profiles"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
CREATE INDEX IF NOT EXISTS "idx_treatment_items_history_author" ON "treatment_items"("medical_history_id", "created_by");

-- ── Pagos ───────────────────────────────────────────────────────────────────────
ALTER TABLE "treatment_payments" ADD COLUMN IF NOT EXISTS "created_by" UUID;

-- Dueño del paciente cuando se registró el pago: el destino del último traspaso
-- anterior al pago; si no hubo, el origen del primer traspaso; si nunca se
-- traspasó, el doctor actual.
UPDATE "treatment_payments" tp
SET "created_by" = COALESCE(
  (SELECT t."to_doctor_id" FROM "patient_transfers" t
     WHERE t."patient_id" = p."id" AND t."transferred_at" <= tp."created_at"
     ORDER BY t."transferred_at" DESC LIMIT 1),
  (SELECT t."from_doctor_id" FROM "patient_transfers" t
     WHERE t."patient_id" = p."id"
     ORDER BY t."transferred_at" ASC LIMIT 1),
  p."current_doctor_id"
)
FROM "medical_histories" mh
JOIN "patients" p ON p."id" = mh."patient_id"
WHERE mh."id" = tp."medical_history_id" AND tp."created_by" IS NULL;

ALTER TABLE "treatment_payments" ALTER COLUMN "created_by" SET NOT NULL;
ALTER TABLE "treatment_payments" ADD CONSTRAINT "treatment_payments_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "profiles"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
CREATE INDEX IF NOT EXISTS "idx_treatment_payments_history_author" ON "treatment_payments"("medical_history_id", "created_by");

commit;
