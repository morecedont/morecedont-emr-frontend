// Reglas de un paciente que comparten Inicio, Pacientes y la ficha.
// Puro (sin directiva ni Prisma en runtime): se puede probar con test:unit.
//
// Estado:
//   - Primera consulta: patients.status = 'pending_first_visit' (manda sobre los otros).
//   - Activo: su última visita fue hace 6 meses o menos.
//   - Inactivo: el resto, incluido un paciente sin visitas.
// Visita: cada historia clínica del paciente, borradores incluidos.
// Clínica: ver src/lib/data/patient-clinic.ts.

import type { Prisma } from "@prisma/client"

export const ACTIVE_WINDOW_MONTHS = 6

export type PatientStatus = "active" | "inactive" | "first_visit_pending"

/** Desde cuándo una visita cuenta para que el paciente esté activo. */
export function activeSince(now: Date = new Date()): Date {
  const d = new Date(now)
  d.setMonth(d.getMonth() - ACTIVE_WINDOW_MONTHS)
  return d
}

export function patientStatus(
  dbStatus: string,
  lastVisit: Date | null | undefined,
  now: Date = new Date(),
): PatientStatus {
  if (dbStatus === "pending_first_visit") return "first_visit_pending"
  if (lastVisit && lastVisit >= activeSince(now)) return "active"
  return "inactive"
}

/** Lee el filtro de estado de la URL. "pending" es el valor viejo de "Primera consulta". */
export function parseStatusFilter(value: string | undefined): PatientStatus | null {
  if (value === "active" || value === "inactive") return value
  if (value === "first_visit" || value === "pending") return "first_visit_pending"
  return null
}

/** El mismo estado, como condición de Prisma, para filtrar antes de paginar. */
export function patientStatusWhere(
  status: PatientStatus,
  now: Date = new Date(),
): Prisma.patientsWhereInput {
  if (status === "first_visit_pending") return { status: "pending_first_visit" }
  const recent = { created_at: { gte: activeSince(now) } }
  return status === "active"
    ? { status: { not: "pending_first_visit" }, medical_histories: { some: recent } }
    : { status: { not: "pending_first_visit" }, medical_histories: { none: recent } }
}
