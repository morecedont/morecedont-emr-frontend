/**
 * Placeholder shape for Fase 2 (§1). Los sub-documentos (medicalBackground,
 * dentalExam, endodontics, treatmentItems) se tipan ahí con los tipos reales
 * de los steps del wizard — acá solo lo mínimo que Fase 0 necesita para que
 * `db.ts` compile.
 */
export interface MedicalHistoryDocument {
  id: string
  patientId: string
  clinicId: string | null
  doctorId: string
  status: "draft" | "active"
  medicalBackground: unknown
  dentalExam: unknown
  endodontics: unknown
  treatmentItems: unknown[]
  clientUpdatedAt: string
  schemaVersion: 1
}
