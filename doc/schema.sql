-- Morecedont EMR: esquema completo de la base (schema public + storage).
-- Generado el 2026-11-29 a partir de prisma/schema.prisma y de la estructura real de la base
-- de producción (RLS, políticas, triggers, funciones, CHECKs, buckets). Sin datos.
-- Se aplica UNA vez, sobre un proyecto de Supabase NUEVO y vacío, desde el SQL Editor.
-- No usar prisma migrate ni prisma db push.

-- ============ Extensiones ============
CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA extensions;
CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA extensions;

-- ============ Tablas, enums, índices y FKs (desde Prisma) ============

-- CreateEnum
CREATE TYPE "appointment_status" AS ENUM ('scheduled', 'confirmed', 'cancelled', 'completed', 'no_show');

-- CreateEnum
CREATE TYPE "patient_status" AS ENUM ('pending_first_visit', 'active');

-- CreateEnum
CREATE TYPE "canal_status" AS ENUM ('visible', 'atretic', 'curvature');

-- CreateEnum
CREATE TYPE "currency_type" AS ENUM ('USD', 'VES', 'EUR');

-- CreateEnum
CREATE TYPE "endodontic_activity" AS ENUM ('opening', 'biopulpectomy', 'necropulpectomy', 'conductometry', 'instrumentation', 'medication', 'conometry', 'obturation', 'coronal_sealing', 'postop_control', 'distance_control');

-- CreateEnum
CREATE TYPE "eruption_status" AS ENUM ('erupted', 'semi', 'not_erupted');

-- CreateEnum
CREATE TYPE "gcal_sync_status" AS ENUM ('pending', 'synced', 'error', 'offline_queued');

-- CreateEnum
CREATE TYPE "instrumentation_type" AS ENUM ('manual', 'rotary_reciprocating');

-- CreateEnum
CREATE TYPE "mobility_grade" AS ENUM ('grade_1', 'grade_2', 'grade_3');

-- CreateEnum
CREATE TYPE "obturation_type" AS ENUM ('lateral_condensation', 'thermoplastic');

-- CreateEnum
CREATE TYPE "pain_quality" AS ENUM ('acute', 'dull', 'pulsating');

-- CreateEnum
CREATE TYPE "pain_relief" AS ENUM ('cold', 'heat', 'sweet', 'analgesics');

-- CreateEnum
CREATE TYPE "pain_type" AS ENUM ('spontaneous', 'provoked');

-- CreateEnum
CREATE TYPE "percussion_result" AS ENUM ('positive', 'negative');

-- CreateEnum
CREATE TYPE "periapical_status" AS ENUM ('radiolucency', 'thickened_lp');

-- CreateEnum
CREATE TYPE "pulp_chamber_status" AS ENUM ('normal', 'calcified', 'open');

-- CreateEnum
CREATE TYPE "tooth_status" AS ENUM ('healthy', 'decayed', 'extracted', 'restored', 'crowned', 'implant', 'missing', 'endodontic');

-- CreateEnum
CREATE TYPE "user_role" AS ENUM ('doctor', 'admin');

-- CreateTable
CREATE TABLE "attachments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "medical_history_id" UUID NOT NULL,
    "file_url" TEXT NOT NULL,
    "file_type" TEXT,
    "description" TEXT,
    "uploaded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "clinics" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "name" TEXT NOT NULL,
    "address" TEXT,
    "phone" TEXT,
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "clinics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "dental_exams" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "medical_history_id" UUID NOT NULL,
    "problem_atm" BOOLEAN DEFAULT false,
    "problem_crowding" BOOLEAN DEFAULT false,
    "problem_periodontitis" BOOLEAN DEFAULT false,
    "problem_gingivitis" BOOLEAN DEFAULT false,
    "problem_habits" BOOLEAN DEFAULT false,
    "problem_takes_aspirin" BOOLEAN DEFAULT false,
    "problem_wisdom_extract" BOOLEAN DEFAULT false,
    "problem_other" TEXT,
    "eruption_status" "eruption_status",
    "specifications" TEXT,
    "observations" TEXT,
    "definitive_diagnosis" TEXT,
    "treatment_plan_notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "dental_exams_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "doctor_clinics" (
    "doctor_id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,

    CONSTRAINT "doctor_clinics_pkey" PRIMARY KEY ("doctor_id","clinic_id")
);

-- CreateTable
CREATE TABLE "patient_transfers" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "patient_id" UUID NOT NULL,
    "from_doctor_id" UUID NOT NULL,
    "to_doctor_id" UUID NOT NULL,
    "transferred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "notes" TEXT,

    CONSTRAINT "patient_transfers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "endodontic_sessions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "endodontic_id" UUID NOT NULL,
    "session_date" DATE,
    "activities" "endodontic_activity"[],
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "endodontic_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "endodontics" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "medical_history_id" UUID NOT NULL,
    "tooth_number" INTEGER NOT NULL,
    "pain_type" "pain_type",
    "pain_intensity" INTEGER,
    "pain_quality" "pain_quality",
    "pain_relief" "pain_relief"[] NOT NULL DEFAULT ARRAY[]::"pain_relief"[],
    "percussion_vertical" "percussion_result",
    "percussion_horizontal" "percussion_result",
    "palpation_apical" "percussion_result",
    "palpation_gum" "percussion_result",
    "mobility_grade" "mobility_grade",
    "thermal_tests" TEXT,
    "pulp_chamber" "pulp_chamber_status",
    "canals" "canal_status",
    "periapical_zone" "periapical_status",
    "pulp_diagnosis" TEXT,
    "periapical_diagnosis" TEXT,
    "canal_name" TEXT,
    "canal_reference" TEXT,
    "canal_length" TEXT,
    "irrigation_protocols" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "instrumentation" "instrumentation_type"[] DEFAULT ARRAY[]::"instrumentation_type"[],
    "obturation" "obturation_type",
    "sealer_cement" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "file_initial" TEXT,
    "file_final" TEXT,
    "file_length" DECIMAL(5,2),
    "file_notes" TEXT,

    CONSTRAINT "endodontics_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "medical_backgrounds" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "medical_history_id" UUID NOT NULL,
    "cardio_heart_problems" BOOLEAN DEFAULT false,
    "cardio_rheumatic_fever" BOOLEAN DEFAULT false,
    "cardio_antibiotics_before" BOOLEAN DEFAULT false,
    "cardio_mitral_valve_prolapse" BOOLEAN DEFAULT false,
    "cardio_easy_fatigue" BOOLEAN DEFAULT false,
    "cardio_high_blood_pressure" BOOLEAN DEFAULT false,
    "senses_ear_problems" BOOLEAN DEFAULT false,
    "senses_smell_taste_changes" BOOLEAN DEFAULT false,
    "senses_vision_problems" BOOLEAN DEFAULT false,
    "senses_bad_breath" BOOLEAN DEFAULT false,
    "resp_frequent_flu" BOOLEAN DEFAULT false,
    "resp_tuberculosis" BOOLEAN DEFAULT false,
    "resp_asthma_sinusitis" BOOLEAN DEFAULT false,
    "resp_chronic_cough_blood" BOOLEAN DEFAULT false,
    "endo_diabetes" BOOLEAN DEFAULT false,
    "endo_thyroid_problems" BOOLEAN DEFAULT false,
    "endo_thirst_frequent_urination" BOOLEAN DEFAULT false,
    "endo_other_glandular" BOOLEAN DEFAULT false,
    "neuro_psychiatric_treatment" BOOLEAN DEFAULT false,
    "neuro_thyroid_problems" BOOLEAN DEFAULT false,
    "neuro_frequent_depression" BOOLEAN DEFAULT false,
    "gastro_liver_problems" BOOLEAN DEFAULT false,
    "gastro_reflux_vomiting" BOOLEAN DEFAULT false,
    "gastro_ulcers" BOOLEAN DEFAULT false,
    "gastro_frequent_diarrhea" BOOLEAN DEFAULT false,
    "gastro_unexplained_weight_loss" BOOLEAN DEFAULT false,
    "renal_kidney_problems" BOOLEAN DEFAULT false,
    "renal_sti" BOOLEAN DEFAULT false,
    "immun_drug_allergy" BOOLEAN DEFAULT false,
    "immun_autoimmune_disease" BOOLEAN DEFAULT false,
    "immun_immunosuppressants" BOOLEAN DEFAULT false,
    "blood_anemia" BOOLEAN DEFAULT false,
    "blood_leukemia" BOOLEAN DEFAULT false,
    "blood_easy_bleeding" BOOLEAN DEFAULT false,
    "female_contraceptives" BOOLEAN DEFAULT false,
    "female_osteoporosis" BOOLEAN DEFAULT false,
    "female_pregnant" BOOLEAN DEFAULT false,
    "female_breastfeeding" BOOLEAN DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "family_hypertension" BOOLEAN DEFAULT false,
    "family_diabetes" BOOLEAN DEFAULT false,
    "family_cardiovascular" BOOLEAN DEFAULT false,
    "family_cancer" BOOLEAN DEFAULT false,
    "family_renal" BOOLEAN DEFAULT false,
    "family_mental_health" BOOLEAN DEFAULT false,
    "family_other" TEXT,
    "clinical_observations" TEXT,
    "allergy_notes" TEXT,

    CONSTRAINT "medical_backgrounds_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "medical_histories" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "patient_id" UUID NOT NULL,
    "doctor_id" UUID NOT NULL,
    "clinic_id" UUID,
    "currency" "currency_type" NOT NULL DEFAULT 'USD',
    "last_dental_visit" DATE,
    "emergency_contact" TEXT,
    "signature_date" DATE,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL DEFAULT 'draft',

    CONSTRAINT "medical_histories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "patients" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "full_name" TEXT NOT NULL,
    "id_number" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "date_of_birth" DATE,
    "gender" TEXT,
    "blood_type" TEXT,
    "address" TEXT,
    "created_by" UUID NOT NULL,
    "current_doctor_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "occupation" TEXT,
    "status" "patient_status" NOT NULL DEFAULT 'active',
    "referred_by" TEXT,
    "approximate_age" INTEGER,
    "emergency_contact_name" TEXT,
    "emergency_contact_relation" TEXT,
    "emergency_contact_phone" TEXT,

    CONSTRAINT "patients_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "profiles" (
    "id" UUID NOT NULL,
    "full_name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "role" "user_role" NOT NULL DEFAULT 'doctor',
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "license_number" TEXT,
    "specialty" TEXT,
    "rejection_reason" TEXT,

    CONSTRAINT "profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tooth_records" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "dental_exam_id" UUID NOT NULL,
    "tooth_number" INTEGER NOT NULL,
    "vestibular_status" "tooth_status" DEFAULT 'healthy',
    "lingual_status" "tooth_status" DEFAULT 'healthy',
    "notes" TEXT,

    CONSTRAINT "tooth_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "treatment_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "medical_history_id" UUID NOT NULL,
    "item_number" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "cost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    -- Quién lo escribió: solo su autor ve el costo (scripts/sql/2026-12-precios-por-autor.sql).
    "created_by" UUID NOT NULL,

    CONSTRAINT "treatment_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "treatment_payments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "medical_history_id" UUID NOT NULL,
    "payment_date" DATE NOT NULL,
    "tooth_unit" TEXT,
    "clinical_activity" TEXT NOT NULL,
    "cost" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "payment" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "balance" DECIMAL(12,2) GENERATED ALWAYS AS (cost - payment) STORED,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    -- Quién lo registró: solo su autor ve los montos.
    "created_by" UUID NOT NULL,

    CONSTRAINT "treatment_payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "endodontic_canals" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "endodontic_id" UUID NOT NULL,
    "canal_code" TEXT NOT NULL,
    "canal_label" TEXT NOT NULL,
    "reference" TEXT,
    "length_mm" DECIMAL(5,2),
    "notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "endodontic_canals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appointments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "doctor_id" UUID NOT NULL,
    "patient_id" UUID NOT NULL,
    "clinic_id" UUID NOT NULL,
    "scheduled_at" TIMESTAMPTZ(6) NOT NULL,
    "duration_minutes" INTEGER NOT NULL DEFAULT 30,
    "treatment_type" TEXT,
    "notes" TEXT,
    "status" "appointment_status" NOT NULL DEFAULT 'scheduled',
    "gcal_event_id" TEXT,
    "gcal_sync_status" "gcal_sync_status" NOT NULL DEFAULT 'pending',
    "gcal_sync_enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "appointments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "doctor_google_tokens" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "doctor_id" UUID NOT NULL,
    "access_token" TEXT NOT NULL,
    "refresh_token" TEXT NOT NULL,
    "token_expiry" TIMESTAMPTZ(6) NOT NULL,
    "calendar_id" TEXT NOT NULL DEFAULT 'primary',
    "google_email" TEXT,
    "broken_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "doctor_google_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appointment_sync_log" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "appointment_id" UUID NOT NULL,
    "operation" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "error_message" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "appointment_sync_log_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "dental_exams_medical_history_id_key" ON "dental_exams"("medical_history_id");

-- CreateIndex
-- Cada doctor registra sus propias clínicas y no repite nombres (scripts/sql/2026-12-clinicas-individuales.sql).
CREATE UNIQUE INDEX "clinics_created_by_name_key" ON "clinics"("created_by", lower("name"));

-- CreateIndex
CREATE INDEX "idx_patient_transfers_patient" ON "patient_transfers"("patient_id");

-- CreateIndex
CREATE INDEX "idx_patient_transfers_from" ON "patient_transfers"("from_doctor_id");

-- CreateIndex
CREATE INDEX "idx_patient_transfers_to" ON "patient_transfers"("to_doctor_id");

-- CreateIndex
CREATE INDEX "idx_endodontics_history" ON "endodontics"("medical_history_id");

-- CreateIndex
CREATE UNIQUE INDEX "medical_backgrounds_medical_history_id_key" ON "medical_backgrounds"("medical_history_id");

-- CreateIndex
CREATE INDEX "idx_medical_histories_doctor" ON "medical_histories"("doctor_id");

-- CreateIndex
CREATE INDEX "idx_medical_histories_patient" ON "medical_histories"("patient_id");

-- CreateIndex
CREATE INDEX "idx_patients_current_doctor" ON "patients"("current_doctor_id");

-- CreateIndex
CREATE UNIQUE INDEX "profiles_email_key" ON "profiles"("email");

-- Un teléfono por cuenta. La app lo guarda en E.164 (+584121234567). NULL se
-- puede repetir. En una base con datos, antes de crearlo hay que normalizar los
-- teléfonos viejos y resolver los repetidos (si no, el CREATE falla).
-- CreateIndex
CREATE UNIQUE INDEX "profiles_phone_key" ON "profiles"("phone");

-- CreateIndex
CREATE INDEX "idx_tooth_records_exam" ON "tooth_records"("dental_exam_id");

-- CreateIndex
CREATE UNIQUE INDEX "tooth_records_dental_exam_id_tooth_number_key" ON "tooth_records"("dental_exam_id", "tooth_number");

-- CreateIndex
CREATE UNIQUE INDEX "treatment_items_medical_history_id_item_number_key" ON "treatment_items"("medical_history_id", "item_number");

-- CreateIndex
CREATE INDEX "idx_treatment_payments_history" ON "treatment_payments"("medical_history_id");
CREATE INDEX "idx_treatment_items_history_author" ON "treatment_items"("medical_history_id", "created_by");
CREATE INDEX "idx_treatment_payments_history_author" ON "treatment_payments"("medical_history_id", "created_by");

-- CreateIndex
CREATE INDEX "idx_endodontic_canals_endodontic" ON "endodontic_canals"("endodontic_id");

-- CreateIndex
CREATE INDEX "idx_appointments_doctor" ON "appointments"("doctor_id");

-- CreateIndex
CREATE INDEX "idx_appointments_patient" ON "appointments"("patient_id");

-- CreateIndex
CREATE INDEX "idx_appointments_clinic" ON "appointments"("clinic_id");

-- CreateIndex
CREATE INDEX "idx_appointments_scheduled_at" ON "appointments"("scheduled_at");

-- CreateIndex
CREATE UNIQUE INDEX "doctor_google_tokens_doctor_id_key" ON "doctor_google_tokens"("doctor_id");

-- CreateIndex
CREATE INDEX "idx_appointment_sync_log_appointment" ON "appointment_sync_log"("appointment_id");

-- AddForeignKey
ALTER TABLE "attachments" ADD CONSTRAINT "attachments_medical_history_id_fkey" FOREIGN KEY ("medical_history_id") REFERENCES "medical_histories"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "clinics" ADD CONSTRAINT "clinics_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "profiles"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "dental_exams" ADD CONSTRAINT "dental_exams_medical_history_id_fkey" FOREIGN KEY ("medical_history_id") REFERENCES "medical_histories"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "doctor_clinics" ADD CONSTRAINT "doctor_clinics_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "doctor_clinics" ADD CONSTRAINT "doctor_clinics_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "patient_transfers" ADD CONSTRAINT "patient_transfers_from_doctor_id_fkey" FOREIGN KEY ("from_doctor_id") REFERENCES "profiles"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "patient_transfers" ADD CONSTRAINT "patient_transfers_to_doctor_id_fkey" FOREIGN KEY ("to_doctor_id") REFERENCES "profiles"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "patient_transfers" ADD CONSTRAINT "patient_transfers_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "endodontic_sessions" ADD CONSTRAINT "endodontic_sessions_endodontic_id_fkey" FOREIGN KEY ("endodontic_id") REFERENCES "endodontics"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "endodontics" ADD CONSTRAINT "endodontics_medical_history_id_fkey" FOREIGN KEY ("medical_history_id") REFERENCES "medical_histories"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "medical_backgrounds" ADD CONSTRAINT "medical_backgrounds_medical_history_id_fkey" FOREIGN KEY ("medical_history_id") REFERENCES "medical_histories"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "medical_histories" ADD CONSTRAINT "medical_histories_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "medical_histories" ADD CONSTRAINT "medical_histories_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "profiles"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "medical_histories" ADD CONSTRAINT "medical_histories_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "patients" ADD CONSTRAINT "patients_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "profiles"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "patients" ADD CONSTRAINT "patients_current_doctor_id_fkey" FOREIGN KEY ("current_doctor_id") REFERENCES "profiles"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- profiles_id_fkey va en la sección de Better Auth: apunta a "user", que se crea más abajo.

-- AddForeignKey
ALTER TABLE "tooth_records" ADD CONSTRAINT "tooth_records_dental_exam_id_fkey" FOREIGN KEY ("dental_exam_id") REFERENCES "dental_exams"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "treatment_items" ADD CONSTRAINT "treatment_items_medical_history_id_fkey" FOREIGN KEY ("medical_history_id") REFERENCES "medical_histories"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "treatment_payments" ADD CONSTRAINT "treatment_payments_medical_history_id_fkey" FOREIGN KEY ("medical_history_id") REFERENCES "medical_histories"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "treatment_items" ADD CONSTRAINT "treatment_items_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "profiles"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;
ALTER TABLE "treatment_payments" ADD CONSTRAINT "treatment_payments_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "profiles"("id") ON DELETE NO ACTION ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "endodontic_canals" ADD CONSTRAINT "endodontic_canals_endodontic_id_fkey" FOREIGN KEY ("endodontic_id") REFERENCES "endodontics"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "profiles"("id") ON DELETE NO ACTION ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_clinic_id_fkey" FOREIGN KEY ("clinic_id") REFERENCES "clinics"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "doctor_google_tokens" ADD CONSTRAINT "doctor_google_tokens_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointment_sync_log" ADD CONSTRAINT "appointment_sync_log_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- ============ Índices adicionales (existen en producción, no en Prisma) ============
CREATE INDEX "idx_appointments_gcal_event_id" ON "public"."appointments" USING btree ("gcal_event_id") WHERE ("gcal_event_id" IS NOT NULL);
CREATE INDEX "idx_attachments_medical_history" ON "public"."attachments" USING btree ("medical_history_id");
CREATE INDEX "idx_medical_histories_patient_created" ON "public"."medical_histories" USING btree ("patient_id", "created_at" DESC);
CREATE INDEX "idx_medical_histories_patient_status_created" ON "public"."medical_histories" USING btree ("patient_id", "status", "created_at");
CREATE INDEX "idx_medical_histories_status" ON "public"."medical_histories" USING btree ("status");

-- ============ CHECK constraints (no modelados en Prisma) ============
ALTER TABLE "public"."appointment_sync_log" ADD CONSTRAINT "appointment_sync_log_direction_check" CHECK ((direction = ANY (ARRAY['push'::text, 'pull'::text])));
ALTER TABLE "public"."appointment_sync_log" ADD CONSTRAINT "appointment_sync_log_operation_check" CHECK ((operation = ANY (ARRAY['create'::text, 'update'::text, 'delete'::text])));
ALTER TABLE "public"."appointment_sync_log" ADD CONSTRAINT "appointment_sync_log_status_check" CHECK ((status = ANY (ARRAY['ok'::text, 'error'::text])));
ALTER TABLE "public"."endodontics" ADD CONSTRAINT "endodontics_pain_intensity_check" CHECK (((pain_intensity >= 1) AND (pain_intensity <= 10)));
ALTER TABLE "public"."profiles" ADD CONSTRAINT "profiles_status_check" CHECK ((status = ANY (ARRAY['pending'::text, 'active'::text, 'rejected'::text, 'suspended'::text])));
ALTER TABLE "public"."tooth_records" ADD CONSTRAINT "tooth_records_tooth_number_check" CHECK ((((tooth_number >= 11) AND (tooth_number <= 18)) OR ((tooth_number >= 21) AND (tooth_number <= 28)) OR ((tooth_number >= 31) AND (tooth_number <= 38)) OR ((tooth_number >= 41) AND (tooth_number <= 48))));
ALTER TABLE "public"."treatment_items" ADD CONSTRAINT "treatment_items_item_number_check" CHECK (((item_number >= 1) AND (item_number <= 33)));

-- ============ Funciones ============
CREATE OR REPLACE FUNCTION public.set_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.update_updated_at()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$function$;

-- ============ Triggers ============
CREATE TRIGGER appointments_updated_at BEFORE UPDATE ON public.appointments FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_dental_exams_updated BEFORE UPDATE ON public.dental_exams FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER doctor_google_tokens_updated_at BEFORE UPDATE ON public.doctor_google_tokens FOR EACH ROW EXECUTE FUNCTION set_updated_at();
CREATE TRIGGER trg_endodontics_updated BEFORE UPDATE ON public.endodontics FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_medical_backgrounds_updated BEFORE UPDATE ON public.medical_backgrounds FOR EACH ROW EXECUTE FUNCTION update_updated_at();
CREATE TRIGGER trg_medical_histories_updated BEFORE UPDATE ON public.medical_histories FOR EACH ROW EXECUTE FUNCTION update_updated_at();

-- ============ Row Level Security ============
ALTER TABLE "public"."appointment_sync_log" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."appointments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."attachments" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."clinics" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."dental_exams" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."doctor_clinics" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."doctor_google_tokens" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."endodontic_canals" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."endodontic_sessions" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."endodontics" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."medical_backgrounds" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."medical_histories" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."patient_transfers" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."patients" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."tooth_records" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."treatment_items" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "public"."treatment_payments" ENABLE ROW LEVEL SECURITY;

-- ============ Políticas RLS ============
CREATE POLICY "Doctor views own sync logs" ON "public"."appointment_sync_log" AS PERMISSIVE FOR SELECT TO public
  USING ((appointment_id IN ( SELECT appointments.id
   FROM appointments
  WHERE (appointments.doctor_id = auth.uid()))));
CREATE POLICY "Doctor manages own appointments" ON "public"."appointments" AS PERMISSIVE FOR ALL TO public
  USING ((doctor_id = auth.uid()))
  WITH CHECK ((doctor_id = auth.uid()));
CREATE POLICY "owner_attachments" ON "public"."attachments" AS PERMISSIVE FOR ALL TO public
  USING ((EXISTS ( SELECT 1
   FROM (medical_histories mh
     JOIN patients p ON ((p.id = mh.patient_id)))
  WHERE ((mh.id = attachments.medical_history_id) AND (p.current_doctor_id = auth.uid())))));
CREATE POLICY "doctor_own_clinics" ON "public"."clinics" AS PERMISSIVE FOR ALL TO public
  USING ((created_by = auth.uid()));
CREATE POLICY "owner_dental_exams" ON "public"."dental_exams" AS PERMISSIVE FOR ALL TO public
  USING ((EXISTS ( SELECT 1
   FROM (medical_histories mh
     JOIN patients p ON ((p.id = mh.patient_id)))
  WHERE ((mh.id = dental_exams.medical_history_id) AND (p.current_doctor_id = auth.uid())))));
CREATE POLICY "doctor_clinic_membership" ON "public"."doctor_clinics" AS PERMISSIVE FOR ALL TO public
  USING ((doctor_id = auth.uid()));
CREATE POLICY "Doctor manages own google tokens" ON "public"."doctor_google_tokens" AS PERMISSIVE FOR ALL TO public
  USING ((doctor_id = auth.uid()))
  WITH CHECK ((doctor_id = auth.uid()));
CREATE POLICY "doctor_endodontic_canals" ON "public"."endodontic_canals" AS PERMISSIVE FOR ALL TO public
  USING ((EXISTS ( SELECT 1
   FROM (endodontics e
     JOIN medical_histories mh ON ((mh.id = e.medical_history_id)))
  WHERE ((e.id = endodontic_canals.endodontic_id) AND (mh.doctor_id = auth.uid())))));
CREATE POLICY "owner_endodontic_sessions" ON "public"."endodontic_sessions" AS PERMISSIVE FOR ALL TO public
  USING ((EXISTS ( SELECT 1
   FROM ((endodontics e
     JOIN medical_histories mh ON ((mh.id = e.medical_history_id)))
     JOIN patients p ON ((p.id = mh.patient_id)))
  WHERE ((e.id = endodontic_sessions.endodontic_id) AND (p.current_doctor_id = auth.uid())))));
CREATE POLICY "owner_endodontics" ON "public"."endodontics" AS PERMISSIVE FOR ALL TO public
  USING ((EXISTS ( SELECT 1
   FROM (medical_histories mh
     JOIN patients p ON ((p.id = mh.patient_id)))
  WHERE ((mh.id = endodontics.medical_history_id) AND (p.current_doctor_id = auth.uid())))));
CREATE POLICY "owner_medical_background" ON "public"."medical_backgrounds" AS PERMISSIVE FOR ALL TO public
  USING ((EXISTS ( SELECT 1
   FROM (medical_histories mh
     JOIN patients p ON ((p.id = mh.patient_id)))
  WHERE ((mh.id = medical_backgrounds.medical_history_id) AND (p.current_doctor_id = auth.uid())))));
CREATE POLICY "owner_sees_histories" ON "public"."medical_histories" AS PERMISSIVE FOR ALL TO public
  USING ((EXISTS ( SELECT 1
   FROM patients
  WHERE ((patients.id = medical_histories.patient_id) AND (patients.current_doctor_id = auth.uid())))));
CREATE POLICY "doctor_creates_transfers" ON "public"."patient_transfers" AS PERMISSIVE FOR INSERT TO public
  WITH CHECK ((from_doctor_id = auth.uid()));
CREATE POLICY "doctor_sees_own_transfers" ON "public"."patient_transfers" AS PERMISSIVE FOR SELECT TO public
  USING (((from_doctor_id = auth.uid()) OR (to_doctor_id = auth.uid())));
CREATE POLICY "owner_creates_patients" ON "public"."patients" AS PERMISSIVE FOR INSERT TO public
  WITH CHECK (((created_by = auth.uid()) AND (current_doctor_id = auth.uid())));
CREATE POLICY "owner_sees_patients" ON "public"."patients" AS PERMISSIVE FOR SELECT TO public
  USING ((current_doctor_id = auth.uid()));
CREATE POLICY "owner_updates_patients" ON "public"."patients" AS PERMISSIVE FOR UPDATE TO public
  USING ((current_doctor_id = auth.uid()));
CREATE POLICY "doctor_own_profile" ON "public"."profiles" AS PERMISSIVE FOR ALL TO public
  USING ((id = auth.uid()));
CREATE POLICY "owner_tooth_records" ON "public"."tooth_records" AS PERMISSIVE FOR ALL TO public
  USING ((EXISTS ( SELECT 1
   FROM ((dental_exams de
     JOIN medical_histories mh ON ((mh.id = de.medical_history_id)))
     JOIN patients p ON ((p.id = mh.patient_id)))
  WHERE ((de.id = tooth_records.dental_exam_id) AND (p.current_doctor_id = auth.uid())))));
CREATE POLICY "owner_treatment_items" ON "public"."treatment_items" AS PERMISSIVE FOR ALL TO public
  USING ((EXISTS ( SELECT 1
   FROM (medical_histories mh
     JOIN patients p ON ((p.id = mh.patient_id)))
  WHERE ((mh.id = treatment_items.medical_history_id) AND (p.current_doctor_id = auth.uid())))));
CREATE POLICY "owner_treatment_payments" ON "public"."treatment_payments" AS PERMISSIVE FOR ALL TO public
  USING ((EXISTS ( SELECT 1
   FROM (medical_histories mh
     JOIN patients p ON ((p.id = mh.patient_id)))
  WHERE ((mh.id = treatment_payments.medical_history_id) AND (p.current_doctor_id = auth.uid())))));

-- ============ Better Auth (login nuevo, reemplaza a Supabase Auth) ============
-- Tablas de Better Auth 1.7, con columnas snake_case (ver prisma/schema.prisma).
-- Los IDs son UUID para conservar los de Supabase Auth al migrar: "user".id = profiles.id.
-- RLS activo y SIN políticas: nadie las lee por la API REST de Supabase (anon ni
-- authenticated). La app las usa por Prisma como dueña de las tablas.
CREATE TABLE "user" (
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
CREATE UNIQUE INDEX "user_email_key" ON "user"("email");

CREATE TABLE "session" (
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
CREATE UNIQUE INDEX "session_token_key" ON "session"("token");
CREATE INDEX "session_user_id_idx" ON "session"("user_id");

CREATE TABLE "account" (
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
CREATE INDEX "account_user_id_idx" ON "account"("user_id");

CREATE TABLE "verification" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "identifier" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT "verification_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "verification_identifier_idx" ON "verification"("identifier");

-- 2FA obligatorio (plugin twoFactor). secret y backup_codes van cifrados con
-- BETTER_AUTH_SECRET: si cambia, todas las cuentas tienen que volver a configurarlo.
-- En una base que ya tiene "user": ALTER TABLE "user" ADD COLUMN "two_factor_enabled" BOOLEAN DEFAULT false;
CREATE TABLE "two_factor" (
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
CREATE INDEX "two_factor_secret_idx" ON "two_factor"("secret");
CREATE INDEX "two_factor_user_id_idx" ON "two_factor"("user_id");

-- Límite de intentos de login, registro, códigos y contraseñas (lib/rate-limit.ts).
-- Solo lo usa el servidor; las filas vencidas se reemplazan al volver a usarse.
CREATE TABLE "rate_limit" (
    "key" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "reset_at" TIMESTAMPTZ(6) NOT NULL,
    CONSTRAINT "rate_limit_pkey" PRIMARY KEY ("key")
);
CREATE INDEX "rate_limit_reset_at_idx" ON "rate_limit"("reset_at");

-- Registro de acciones de admin y eventos de seguridad (lib/audit.ts). Sin datos
-- clínicos ni contraseñas. Sin FK para que la fila quede aunque se borre la cuenta.
CREATE TABLE "audit_log" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "actor_id" UUID,
    "action" TEXT NOT NULL,
    "target_id" UUID,
    "metadata" JSONB,
    "ip" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT now(),
    CONSTRAINT "audit_log_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "audit_log_actor_id_created_at_idx" ON "audit_log"("actor_id", "created_at");
CREATE INDEX "audit_log_target_id_created_at_idx" ON "audit_log"("target_id", "created_at");
CREATE INDEX "audit_log_action_created_at_idx" ON "audit_log"("action", "created_at");

ALTER TABLE "user" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "session" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "account" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "verification" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "two_factor" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "rate_limit" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "audit_log" ENABLE ROW LEVEL SECURITY;

-- ============ Acceso compartido a pacientes ============
-- El doctor actual de un paciente (patients.current_doctor_id) le da acceso a otro
-- doctor activo: 'view' (lee la ficha, todas las historias y los archivos) o 'edit'
-- (además edita las historias, sus pagos y sube archivos). Solo el doctor actual
-- da, cambia o quita accesos; al traspasar el paciente se borran todos.
-- Para staging y producción: scripts/sql/2026-12-patient-access.sql (mismo DDL).
CREATE TABLE "patient_access" (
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
CREATE UNIQUE INDEX "patient_access_patient_id_doctor_id_key" ON "patient_access"("patient_id", "doctor_id");
CREATE INDEX "idx_patient_access_doctor" ON "patient_access"("doctor_id");
ALTER TABLE "patient_access" ADD CONSTRAINT "patient_access_patient_id_fkey" FOREIGN KEY ("patient_id") REFERENCES "patients"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "patient_access" ADD CONSTRAINT "patient_access_doctor_id_fkey" FOREIGN KEY ("doctor_id") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "patient_access" ADD CONSTRAINT "patient_access_granted_by_fkey" FOREIGN KEY ("granted_by") REFERENCES "profiles"("id") ON DELETE CASCADE ON UPDATE NO ACTION;
ALTER TABLE "patient_access" ENABLE ROW LEVEL SECURITY;

-- El perfil cuelga de la cuenta de Better Auth (antes, de auth.users de Supabase).
-- En una base que ya tiene datos (staging, producción) no se aplica esta sección:
-- se corre scripts/migrate-accounts/2-migrate.sql, que crea estas tablas, copia las
-- cuentas de auth.users a "user" y recién después cambia profiles_id_fkey.
ALTER TABLE "profiles" ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE NO ACTION;

-- ============ Storage: buckets ============
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('clinical-records', 'clinical-records', false, 157286400, '{image/jpeg,image/png,image/webp,application/pdf,application/dicom,application/octet-stream}'::text[])
ON CONFLICT (id) DO NOTHING;
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('assets', 'assets', true, NULL, NULL)
ON CONFLICT (id) DO NOTHING;

-- ============ Storage: políticas ============
-- Con Better Auth nadie entra a Storage como "authenticated" (no hay sesiones de
-- Supabase): el servidor usa la service role (lib/storage.ts), que no pasa por
-- estas políticas, y el navegador solo sube con URLs firmadas por el servidor.
-- Se dejan porque no abren nada; el control de acceso está en las Server Actions.
CREATE POLICY "doctor_delete_own_files" ON "storage"."objects" AS PERMISSIVE FOR DELETE TO authenticated
  USING (((bucket_id = 'clinical-records'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
CREATE POLICY "doctor_read_own_files" ON "storage"."objects" AS PERMISSIVE FOR SELECT TO authenticated
  USING (((bucket_id = 'clinical-records'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
CREATE POLICY "doctor_update_own_files" ON "storage"."objects" AS PERMISSIVE FOR UPDATE TO authenticated
  USING (((bucket_id = 'clinical-records'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
CREATE POLICY "doctor_upload_own_files" ON "storage"."objects" AS PERMISSIVE FOR INSERT TO authenticated
  WITH CHECK (((bucket_id = 'clinical-records'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));

-- ============ Opcional: activar RLS automáticamente en tablas nuevas ============
-- Producción tiene el event trigger "ensure_rls". Si este bloque falla por permisos,
-- se puede omitir: todas las tablas de arriba ya tienen RLS activado.
CREATE OR REPLACE FUNCTION public.rls_auto_enable()
 RETURNS event_trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog'
AS $function$
DECLARE
  cmd record;
BEGIN
  FOR cmd IN
    SELECT *
    FROM pg_event_trigger_ddl_commands()
    WHERE command_tag IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
      AND object_type IN ('table','partitioned table')
  LOOP
     IF cmd.schema_name IS NOT NULL AND cmd.schema_name IN ('public') AND cmd.schema_name NOT IN ('pg_catalog','information_schema') AND cmd.schema_name NOT LIKE 'pg_toast%' AND cmd.schema_name NOT LIKE 'pg_temp%' THEN
      BEGIN
        EXECUTE format('alter table if exists %s enable row level security', cmd.object_identity);
        RAISE LOG 'rls_auto_enable: enabled RLS on %', cmd.object_identity;
      EXCEPTION
        WHEN OTHERS THEN
          RAISE LOG 'rls_auto_enable: failed to enable RLS on %', cmd.object_identity;
      END;
     ELSE
        RAISE LOG 'rls_auto_enable: skip % (either system schema or not in enforced list: %.)', cmd.object_identity, cmd.schema_name;
     END IF;
  END LOOP;
END;
$function$;

DO $$ BEGIN
  CREATE EVENT TRIGGER ensure_rls ON ddl_command_end
    WHEN TAG IN ('CREATE TABLE', 'CREATE TABLE AS', 'SELECT INTO')
    EXECUTE FUNCTION public.rls_auto_enable();
EXCEPTION WHEN OTHERS THEN RAISE NOTICE 'ensure_rls no creado: %', SQLERRM;
END $$;

