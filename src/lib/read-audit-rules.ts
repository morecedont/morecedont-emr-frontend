// Reglas puras del registro de lecturas de pacientes (auditRead en lib/audit.ts).
// Sin imports de servidor: las usan audit.ts y scripts/unit/read-audit.test.ts.

/** Qué se leyó. */
export type ReadAction =
  | "patient.viewed" // ficha del paciente
  | "history.viewed" // una historia clínica
  | "patient_files.viewed" // galería de archivos del paciente
  | "attachment.opened" // ver o bajar un archivo

export const READ_ACTIONS: readonly ReadAction[] = [
  "patient.viewed",
  "history.viewed",
  "patient_files.viewed",
  "attachment.opened",
]

/** La misma lectura del mismo doctor no se vuelve a anotar dentro de 10 minutos. */
export const READ_DEDUPE_SECONDS = 10 * 60

export type ReadEntry = {
  action: ReadAction
  actorId: string
  patientId: string
  historyId?: string | null
  attachmentId?: string | null
}

/**
 * Clave de una lectura: doctor, qué, paciente y, si hay, historia o archivo. Solo
 * ids, nunca datos clínicos. Dos lecturas con la misma clave dentro de 10 minutos
 * cuentan como una (recargar la página o cambiar de pestaña no llena el registro).
 */
export function readAuditKey(entry: ReadEntry): string {
  return [entry.action, entry.actorId, entry.patientId, entry.historyId ?? "-", entry.attachmentId ?? "-"].join(":")
}

/** ¿Hay que anotar la lectura? No, si la misma se anotó hace menos de 10 minutos. */
export function shouldRecordRead(lastRecordedAt: Date | string | null | undefined, now: Date = new Date()): boolean {
  if (!lastRecordedAt) return true
  const last = new Date(lastRecordedAt).getTime()
  if (Number.isNaN(last)) return true
  return now.getTime() - last >= READ_DEDUPE_SECONDS * 1000
}
