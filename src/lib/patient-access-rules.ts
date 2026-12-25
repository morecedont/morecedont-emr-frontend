// Reglas de acceso a un paciente. Sin imports para probarlas solas
// (scripts/unit/patient-access.test.ts); la lectura de la base está en
// lib/patient-access.ts.
//
// - owner: el doctor actual (patients.current_doctor_id). Hace todo.
// - edit:  acceso compartido "ver y editar". Lee todo y edita las historias, sus
//          pagos y sube archivos.
// - view:  acceso compartido "ver". Lee la ficha, todas las historias y los archivos.
// - null:  sin acceso al paciente. Igual puede leer las historias que creó él
//          (el doctor anterior después de un traspaso).
//
// Solo el owner edita la ficha, crea historias, confirma o descarta borradores,
// borra archivos, agenda citas, traspasa y da o quita accesos.
//
// Precios: cada tratamiento del plan y cada pago guarda quién lo escribió
// (created_by), y sus montos los ve y los cambia solo su autor (decidido
// 2026-12-21). Los demás que leen la historia ven el tratamiento sin plata: el
// acceso compartido, el doctor nuevo después de un traspaso (no ve los montos del
// anterior) y el anterior (no ve los del nuevo). Quien edita historias (owner o
// "edit") agrega sus propios tratamientos y pagos.

export type PatientRole = "owner" | "edit" | "view" | null
export type AccessLevel = "view" | "edit"

export const ACCESS_LEVELS: readonly AccessLevel[] = ["view", "edit"]

export function isAccessLevel(value: unknown): value is AccessLevel {
  return value === "view" || value === "edit"
}

export function resolvePatientRole(
  currentDoctorId: string | null | undefined,
  grantLevel: string | null | undefined,
  doctorId: string
): PatientRole {
  if (currentDoctorId && currentDoctorId === doctorId) return "owner"
  if (isAccessLevel(grantLevel)) return grantLevel
  return null
}

/** Ve la ficha completa y todas las historias. */
export function canReadPatient(role: PatientRole): boolean {
  return role !== null
}

/** Edita historias (secciones, plan, pagos) y sube archivos. */
export function canEditHistories(role: PatientRole): boolean {
  return role === "owner" || role === "edit"
}

/** Ficha, historias nuevas, borradores, borrar archivos, citas, traspaso y accesos. */
export function isOwner(role: PatientRole): boolean {
  return role === "owner"
}

/** Ve el monto de un tratamiento o un pago (y lo usa en su presupuesto): solo su autor. */
export function canSeeAmount(authorId: string | null | undefined, doctorId: string): boolean {
  return !!authorId && authorId === doctorId
}

/** Lee una historia: con acceso al paciente, o porque la creó. */
export function canReadHistory(role: PatientRole, isCreator: boolean): boolean {
  return role !== null || isCreator
}
