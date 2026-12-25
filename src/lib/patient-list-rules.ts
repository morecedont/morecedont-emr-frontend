// Reglas de la lista de Pacientes (encabezado, filas, filtros de estado, vacíos).
// Puras, sin Prisma ni React, para poder probarlas con `npm run test:unit`.
// Los días viajan como "yyyy-MM-dd", siempre en la hora de Venezuela (venezuela-time.ts).
// No importa otros módulos: así lo carga la prueba unitaria sin compilar.

export type StatusFilterValue = "" | "active" | "first_visit" | "inactive"

/** Botones de estado, en el orden del mockup. `value` es el de la URL (?status=). */
export const STATUS_FILTERS: { value: StatusFilterValue; label: string }[] = [
  { value: "", label: "Todos" },
  { value: "active", label: "Activos" },
  { value: "first_visit", label: "Primera consulta" },
  { value: "inactive", label: "Inactivos" },
]

/** "10 pacientes · 2 esperan su primera consulta." */
export function listSummary(total: number, pendingFirstVisit: number): string {
  if (total === 0) return "Todavía no tienes pacientes registrados."
  const people = `${total} ${total === 1 ? "paciente" : "pacientes"}`
  if (pendingFirstVisit === 0) return `${people}.`
  const waiting = pendingFirstVisit === 1 ? "1 espera" : `${pendingFirstVisit} esperan`
  return `${people} · ${waiting} su primera consulta.`
}

/**
 * Título del tratamiento en curso: el primer ítem del plan de la historia
 * confirmada más reciente ("Endodoncia 36"); sin plan, "Historia clínica".
 * (Las sesiones planificadas no existen en la base: no hay barra de avance.)
 */
export function inProgressTitle(firstPlanItem: string | null | undefined): string {
  const text = firstPlanItem?.trim()
  return text ? text : "Historia clínica"
}

/** Segunda línea de la fila (antes de "Última visita ..."). */
export function rowSubtitle(p: {
  status: "active" | "inactive" | "first_visit_pending"
  inProgress: string | null
  hasVisits: boolean
}): string {
  if (p.status === "first_visit_pending") return "Sin historia clínica"
  if (p.inProgress) return p.inProgress
  return p.hasVisits ? "Sin tratamiento en curso" : "Sin visitas"
}

const MES3 = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]

/** "9 dic" (o "9 dic 2025" si no es de este año) de un "yyyy-MM-dd". */
export function visitDate(date: string, today: string): string {
  const day = Number(date.slice(8, 10))
  const month = MES3[Number(date.slice(5, 7)) - 1]
  return date.slice(0, 4) === today.slice(0, 4) ? `${day} ${month}` : `${day} ${month} ${date.slice(0, 4)}`
}

/** "9 dic 2026" de un "yyyy-MM-dd": la fecha completa del resumen. */
export function visitDateFull(date: string): string {
  return `${Number(date.slice(8, 10))} ${MES3[Number(date.slice(5, 7)) - 1]} ${date.slice(0, 4)}`
}

/** Edad en años: de la fecha de nacimiento, o la aproximada si no hay. */
export function patientAge(dob: string | null, approximate: number | null, today: string): number | null {
  if (dob) {
    let age = Number(today.slice(0, 4)) - Number(dob.slice(0, 4))
    if (today.slice(5) < dob.slice(5)) age--
    return age >= 0 ? age : null
  }
  return approximate ?? null
}

/** Alertas médicas del último antecedente guardado. */
export function medicalAlerts(bg: { drugAllergy: boolean; easyBleeding: boolean } | null): string[] {
  const alerts: string[] = []
  if (bg?.drugAllergy) alerts.push("Alergia confirmada")
  if (bg?.easyBleeding) alerts.push("Sangrado fácil")
  return alerts
}

export type PatientTab = "mine" | "shared"
export type EmptyKind = "none" | "no-patients" | "no-shared" | "no-results"

/** Cuál de las tres pantallas vacías toca (o ninguna si hay filas). */
export function emptyKind(p: { tab: PatientTab; shown: number; mineTotal: number; sharedTotal: number }): EmptyKind {
  if (p.shown > 0) return "none"
  if (p.tab === "mine" && p.mineTotal === 0) return "no-patients"
  if (p.tab === "shared" && p.sharedTotal === 0) return "no-shared"
  return "no-results"
}

/** Texto de "Sin resultados": con búsqueda la nombra; sin ella, invita a cambiar los filtros. */
export function noResultsText(query: string): string {
  const q = query.trim()
  return q ? `No encontramos “${q}” con estos filtros.` : "Prueba con otro estado o clínica."
}

/** "1–10 de 23" */
export function pageRange(page: number, pageSize: number, total: number): string {
  if (total === 0) return ""
  const from = (page - 1) * pageSize + 1
  return `${from}–${Math.min(total, page * pageSize)} de ${total}`
}
