// Esquemas de entrada de la historia clínica: antecedentes (largo de los textos),
// examen dental, endodoncia, plan de tratamiento y pagos. Puro (ver common.ts).
import { z } from "zod"
import type {
  canal_status,
  endodontic_activity,
  eruption_status,
  instrumentation_type,
  mobility_grade,
  obturation_type,
  pain_quality,
  pain_type,
  percussion_result,
  periapical_status,
  pulp_chamber_status,
  tooth_status,
} from "@prisma/client"
import {
  TEXT_LONG,
  TEXT_SHORT,
  TEXT_TINY,
  isoDate,
  isoDateOrEmpty,
  measure,
  money,
  nullableText,
  optionalEnum,
  text,
  toothNumber,
} from "./common.ts"

// ─── Opciones (los enums de la base) ──────────────────────────────────────────
// La lista se escribe acá para que el módulo se pueda probar sin el cliente de
// Prisma. `Same` hace fallar `tsc` si la base agrega o quita un valor.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
const same = <T extends true>(): T | undefined => undefined

export const PAIN_TYPE = ["spontaneous", "provoked"] as const
export const PAIN_QUALITY = ["acute", "dull", "pulsating"] as const
export const PERCUSSION = ["positive", "negative"] as const
export const MOBILITY = ["grade_1", "grade_2", "grade_3"] as const
export const PULP_CHAMBER = ["normal", "calcified", "open"] as const
export const CANAL_STATUS = ["visible", "atretic", "curvature"] as const
export const PERIAPICAL = ["radiolucency", "thickened_lp"] as const
export const INSTRUMENTATION = ["manual", "rotary_reciprocating"] as const
export const OBTURATION = ["lateral_condensation", "thermoplastic"] as const
export const ENDO_ACTIVITY = [
  "opening", "biopulpectomy", "necropulpectomy", "conductometry", "instrumentation",
  "medication", "conometry", "obturation", "coronal_sealing", "postop_control", "distance_control",
] as const
export const TOOTH_STATUS = [
  "healthy", "decayed", "extracted", "restored", "crowned", "implant", "missing", "endodontic",
] as const
export const ERUPTION = ["erupted", "semi", "not_erupted"] as const

same<Same<(typeof PAIN_TYPE)[number], pain_type>>()
same<Same<(typeof PAIN_QUALITY)[number], pain_quality>>()
same<Same<(typeof PERCUSSION)[number], percussion_result>>()
same<Same<(typeof MOBILITY)[number], mobility_grade>>()
same<Same<(typeof PULP_CHAMBER)[number], pulp_chamber_status>>()
same<Same<(typeof CANAL_STATUS)[number], canal_status>>()
same<Same<(typeof PERIAPICAL)[number], periapical_status>>()
same<Same<(typeof INSTRUMENTATION)[number], instrumentation_type>>()
same<Same<(typeof OBTURATION)[number], obturation_type>>()
same<Same<(typeof ENDO_ACTIVITY)[number], endodontic_activity>>()
same<Same<(typeof TOOTH_STATUS)[number], tooth_status>>()
same<Same<(typeof ERUPTION)[number], eruption_status>>()

// ─── Antecedentes ─────────────────────────────────────────────────────────────
// Las claves y los tipos los resuelve pickMedicalBackground (fase 1); acá solo
// el largo de los textos.
export const backgroundTextsSchema = z.object({
  family_other: nullableText(TEXT_LONG),
  clinical_observations: nullableText(TEXT_LONG),
  allergy_notes: nullableText(TEXT_LONG),
})

// ─── Examen dental ────────────────────────────────────────────────────────────
export const dentalExamSchema = z.object({
  problem_atm: z.boolean(),
  problem_crowding: z.boolean(),
  problem_periodontitis: z.boolean(),
  problem_gingivitis: z.boolean(),
  problem_habits: z.boolean(),
  problem_takes_aspirin: z.boolean(),
  problem_wisdom_extract: z.boolean(),
  problem_other: text(TEXT_LONG),
  eruption_status: optionalEnum(ERUPTION),
  specifications: text(TEXT_LONG),
  observations: text(TEXT_LONG),
  definitive_diagnosis: text(TEXT_LONG),
  treatment_plan_notes: text(TEXT_LONG),
})

// 32 permanentes + 20 temporales.
export const toothRecordsSchema = z
  .array(
    z.object({
      toothNumber,
      vestibularStatus: z.enum(TOOTH_STATUS),
      lingualStatus: z.enum(TOOTH_STATUS),
    })
  )
  .max(52)

// ─── Endodoncia ───────────────────────────────────────────────────────────────
export const endodonticSchema = z.object({
  toothNumber,
  painType: optionalEnum(PAIN_TYPE),
  painIntensity: z.number().int().min(0).max(10).nullable(),
  painQuality: optionalEnum(PAIN_QUALITY),
  // Se limpia después (cleanPainRelief): los valores que no existen se descartan
  // en vez de dar error, como siempre. Acá solo se acota el tamaño.
  painRelief: z.array(z.string().max(TEXT_TINY)).max(10),
  percussionVertical: optionalEnum(PERCUSSION),
  percussionHorizontal: optionalEnum(PERCUSSION),
  palpationApical: optionalEnum(PERCUSSION),
  palpationGum: optionalEnum(PERCUSSION),
  mobilityGrade: optionalEnum(MOBILITY),
  thermalTests: text(TEXT_LONG),
  pulpChamber: optionalEnum(PULP_CHAMBER),
  canals: optionalEnum(CANAL_STATUS),
  periapicalZone: optionalEnum(PERIAPICAL),
  pulpDiagnosis: text(TEXT_LONG),
  periapicalDiagnosis: text(TEXT_LONG),
  canalName: text(TEXT_SHORT),
  canalReference: text(TEXT_SHORT),
  canalLength: text(TEXT_TINY),
  irrigationProtocols: z.array(z.string().max(TEXT_SHORT)).max(30),
  instrumentation: z.array(z.enum(INSTRUMENTATION)).max(INSTRUMENTATION.length),
  obturation: optionalEnum(OBTURATION),
  sealerCement: nullableText(TEXT_SHORT),
  file_initial: nullableText(TEXT_TINY),
  file_final: nullableText(TEXT_TINY),
  file_length: measure,
  file_notes: nullableText(TEXT_LONG),
})

export const endoSessionsSchema = z
  .array(
    z.object({
      date: isoDateOrEmpty,
      activities: z.array(z.enum(ENDO_ACTIVITY)).max(ENDO_ACTIVITY.length),
      notes: text(TEXT_LONG),
    })
  )
  .max(100)

export const canalsSchema = z
  .array(
    z.object({
      canal_code: text(TEXT_TINY),
      canal_label: text(TEXT_SHORT),
      reference: text(TEXT_SHORT),
      length_mm: measure,
      notes: text(TEXT_LONG),
    })
  )
  .max(20)

// ─── Plan de tratamiento y pagos ──────────────────────────────────────────────
export const treatmentItemsSchema = z
  .array(
    z.object({
      itemNumber: z.number().int().min(1).max(10_000),
      description: text(TEXT_SHORT),
      cost: money,
    })
  )
  .max(500)

export const paymentRowSchema = z.object({
  date: isoDateOrEmpty,
  toothUnit: text(TEXT_TINY),
  clinicalActivity: text(TEXT_SHORT),
  cost: money,
  payment: money,
})

export const treatmentPaymentsSchema = z.array(paymentRowSchema).max(1000)

/** Un pago suelto (addPayment): la fecha y la actividad son obligatorias. */
export const singlePaymentSchema = paymentRowSchema.extend({
  date: isoDate,
  clinicalActivity: text(TEXT_SHORT).trim().min(1),
})

// ─── Nombres de los campos para los mensajes ──────────────────────────────────
export const HISTORY_LABELS: Record<string, string> = {
  family_other: "Otros antecedentes familiares",
  clinical_observations: "Observaciones clínicas",
  allergy_notes: "Alergias",
  problem_other: "Otro problema",
  eruption_status: "Erupción",
  specifications: "Especificaciones",
  observations: "Observaciones",
  definitive_diagnosis: "Diagnóstico definitivo",
  treatment_plan_notes: "Notas del plan de tratamiento",
  toothNumber: "La pieza",
  vestibularStatus: "El estado vestibular",
  lingualStatus: "El estado lingual",
  painType: "Tipo de dolor",
  painIntensity: "Intensidad del dolor",
  painQuality: "Calidad del dolor",
  painRelief: "Alivio del dolor",
  percussionVertical: "Percusión vertical",
  percussionHorizontal: "Percusión horizontal",
  palpationApical: "Palpación apical",
  palpationGum: "Palpación de encía",
  mobilityGrade: "Movilidad",
  thermalTests: "Pruebas térmicas",
  pulpChamber: "Cámara pulpar",
  canals: "Conductos",
  periapicalZone: "Zona periapical",
  pulpDiagnosis: "Diagnóstico pulpar",
  periapicalDiagnosis: "Diagnóstico periapical",
  irrigationProtocols: "Irrigación",
  instrumentation: "Instrumentación",
  obturation: "Obturación",
  sealerCement: "Cemento sellador",
  file_initial: "Lima inicial",
  file_final: "Lima final",
  file_length: "Longitud de la lima",
  file_notes: "Notas de las limas",
  activities: "Actividad de la sesión",
  notes: "Notas",
  canal_code: "Conducto",
  canal_label: "Nombre del conducto",
  reference: "Referencia",
  length_mm: "Longitud del conducto",
  itemNumber: "Número de ítem",
  description: "Descripción",
  cost: "Costo",
  payment: "Abono",
  date: "Fecha",
  toothUnit: "Pieza o unidad",
  clinicalActivity: "Actividad clínica",
}
