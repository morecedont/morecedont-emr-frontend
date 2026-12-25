-- Deshace scripts/sql/2026-12-precios-por-autor.sql: borra la columna created_by de
-- los tratamientos y los pagos (con sus índices y llaves). Los montos quedan igual;
-- solo se pierde quién escribió cada uno. Antes de correrlo, volver al código que
-- no usa la columna.

begin;

DROP INDEX IF EXISTS "idx_treatment_items_history_author";
ALTER TABLE "treatment_items" DROP CONSTRAINT IF EXISTS "treatment_items_created_by_fkey";
ALTER TABLE "treatment_items" DROP COLUMN IF EXISTS "created_by";

DROP INDEX IF EXISTS "idx_treatment_payments_history_author";
ALTER TABLE "treatment_payments" DROP CONSTRAINT IF EXISTS "treatment_payments_created_by_fkey";
ALTER TABLE "treatment_payments" DROP COLUMN IF EXISTS "created_by";

commit;
