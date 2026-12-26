// Reglas de la vista de Agenda (semana por horas, mini calendario, Próximas).
// Puras, sin Prisma ni React, para poder probarlas con `npm run test:unit`.
// Los días viajan como "yyyy-MM-dd" y las horas como "HH:mm", siempre en la hora de
// Venezuela (ver venezuela-time.ts): nunca se usa la zona de la computadora.
// No importa otros módulos: así lo carga la prueba unitaria sin compilar.

/** La grilla va de 7:00 a 21:00. */
export const GRID_START_HOUR = 7
export const GRID_END_HOUR = 21
/** Cada fila de la grilla vale 5 minutos. */
export const MINUTES_PER_ROW = 5
export const GRID_ROWS = ((GRID_END_HOUR - GRID_START_HOUR) * 60) / MINUTES_PER_ROW
/** Al pasar el mouse por un hueco, el horario se redondea a 15 minutos. */
export const SNAP_MINUTES = 15

const DAY_MS = 86_400_000

const toUtc = (date: string) => {
  const [y, m, d] = date.split("-").map(Number)
  return Date.UTC(y, m - 1, d)
}
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10)

/** Suma `n` días (puede ser negativo) a un "yyyy-MM-dd". */
export const addDays = (date: string, n: number) => fromUtc(toUtc(date) + n * DAY_MS)

/** Día de la semana: 0 = domingo … 6 = sábado. */
export const dayOfWeek = (date: string) => new Date(toUtc(date)).getUTCDay()

/** El lunes de la semana de `date`. */
export const mondayOf = (date: string) => addDays(date, -((dayOfWeek(date) + 6) % 7))

/** Los 7 días (lunes a domingo) de la semana de `date`. */
export const weekOf = (date: string) => {
  const monday = mondayOf(date)
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i))
}

/** "yyyy-MM" de un día. */
export const monthOf = (date: string) => date.slice(0, 7)

/** Corre un mes "yyyy-MM" `delta` meses. */
export function shiftMonthKey(month: string, delta: number): string {
  const [y, m] = month.split("-").map(Number)
  const index = y * 12 + (m - 1) + delta
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`
}

/** Minutos desde la medianoche de una hora "HH:mm". */
export function minutesOf(time: string): number {
  const [h, m] = time.split(":").map(Number)
  return h * 60 + m
}

/** "HH:mm" de minutos desde la medianoche. */
export const timeOfMinutes = (mins: number) =>
  `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`

/** "9:30 AM" de una hora "HH:mm". */
export function time12(time: string): string {
  const [h, m] = time.split(":").map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`
}

/** "9 AM", para el eje de horas. */
export const hour12 = (h: number) => `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`

/** "María Fernanda Rondón" → "María F.". Con una sola palabra, esa palabra. */
export function shortName(fullName: string): string {
  const words = fullName.trim().split(/\s+/)
  return words.length > 1 ? `${words[0]} ${words[1][0]}.` : words[0]
}

// ─── Estado visual de una cita ──────────────────────────────────────────────

export type ApptStatus = "scheduled" | "confirmed" | "cancelled" | "completed" | "no_show"

/** Lo que se dibuja: el estado guardado o "Sin marcar" (solo visual). */
export type VisualStatus = "confirmed" | "scheduled" | "completed" | "no_show" | "unmarked"

/** Abierta = todavía puede pasar o falta marcarla. */
export const isOpenStatus = (status: ApptStatus) => status === "scheduled" || status === "confirmed"

export type TimedAppt = { scheduled_at: string; duration_minutes: number; status: ApptStatus }

/** Cuándo termina la cita. */
export const endOf = (a: Pick<TimedAppt, "scheduled_at" | "duration_minutes">) =>
  new Date(new Date(a.scheduled_at).getTime() + a.duration_minutes * 60_000)

/**
 * Cómo se ve la cita. Una abierta que ya terminó (hora de Venezuela) se muestra
 * "Sin marcar" para que el doctor la marque; el estado guardado no cambia.
 * Las canceladas no se dibujan: devuelve null.
 */
export function visualStatus(a: TimedAppt, now: Date): VisualStatus | null {
  if (a.status === "cancelled") return null
  if (isOpenStatus(a.status) && endOf(a).getTime() <= now.getTime()) return "unmarked"
  return a.status
}

/** Las que se dibujan en la agenda: sin las canceladas. */
export const visibleAppts = <T extends TimedAppt>(appts: T[]) => appts.filter((a) => a.status !== "cancelled")

/**
 * Las siguientes `limit` citas abiertas que todavía no terminaron, en orden.
 * (Sin las completadas, ni las canceladas, ni las de hoy que ya terminaron.)
 */
export function upcomingAppts<T extends TimedAppt>(appts: T[], now: Date, limit = 4): T[] {
  return appts
    .filter((a) => isOpenStatus(a.status) && endOf(a).getTime() > now.getTime())
    .sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))
    .slice(0, limit)
}

const DOW3 = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"]
const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"]
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
const MES3 = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]

export const dow3 = (date: string) => DOW3[dayOfWeek(date)]
export const dayName = (date: string) => DIAS[dayOfWeek(date)]
export const dayNum = (date: string) => Number(date.slice(8, 10))
export const monthName = (date: string) => MESES[Number(date.slice(5, 7)) - 1]
export const monthName3 = (date: string) => MES3[Number(date.slice(5, 7)) - 1]
export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

/** "Hoy", "Mañana" o "Vie 18". */
export function relativeDay(date: string, today: string): string {
  if (date === today) return "Hoy"
  if (date === addDays(today, 1)) return "Mañana"
  return `${dow3(date)} ${dayNum(date)}`
}

/** "Diciembre 2026". */
export const monthTitle = (date: string) => `${capitalize(monthName(date))} ${date.slice(0, 4)}`

/**
 * Título de la barra de navegación:
 * semana "14 – 20 de diciembre 2026" (o "28 dic – 3 ene 2027"); día "Viernes 18 de diciembre".
 */
export function rangeTitle(view: "week" | "day", date: string): string {
  if (view === "day") return `${capitalize(dayName(date))} ${dayNum(date)} de ${monthName(date)}`
  const days = weekOf(date)
  const first = days[0]
  const last = days[6]
  if (monthOf(first) === monthOf(last)) {
    return `${dayNum(first)} – ${dayNum(last)} de ${monthName(last)} ${last.slice(0, 4)}`
  }
  return `${dayNum(first)} ${monthName3(first)} – ${dayNum(last)} ${monthName3(last)} ${last.slice(0, 4)}`
}

/** Encabezado del resumen: "Esta semana" o "Semana del 21 de diciembre". */
export function weekKicker(date: string, today: string): string {
  if (mondayOf(date) === mondayOf(today)) return "Esta semana"
  const monday = mondayOf(date)
  return `Semana del ${dayNum(monday)} de ${monthName(monday)}`
}

/**
 * Subtítulo del resumen. `total`: citas de la semana; `pending`: las Agendadas
 * por confirmar; `hasAny`: si el doctor tiene alguna cita en el rango cargado.
 */
export function weekSummary(total: number, pending: number, hasAny: boolean): string {
  if (!hasAny) return "Todavía no tienes citas agendadas."
  if (total === 0) return "No tienes citas esta semana."
  const count = total === 1 ? "1 cita" : `${total} citas`
  const rest = pending === 0 ? "." : ` · ${pending === 1 ? "1 por confirmar" : `${pending} por confirmar`}.`
  return `${count} esta semana${rest}`
}

// ─── Posición en la grilla ──────────────────────────────────────────────────

/** Fila (1 = 7:00 AM) donde empieza una hora; se queda dentro de la grilla. */
export function rowOf(time: string): number {
  const row = Math.floor((minutesOf(time) - GRID_START_HOUR * 60) / MINUTES_PER_ROW) + 1
  return Math.min(Math.max(row, 1), GRID_ROWS)
}

/** Cuántas filas ocupa una duración, sin salirse de la grilla. */
export function rowSpan(time: string, durationMinutes: number): number {
  const start = rowOf(time)
  const span = Math.max(Math.round(durationMinutes / MINUTES_PER_ROW), 1)
  return Math.min(span, GRID_ROWS - start + 1)
}

/** Redondea una hora a los 15 minutos más cercanos hacia abajo, dentro de la grilla. */
export function snapTime(minutes: number): string {
  const lo = GRID_START_HOUR * 60
  const hi = GRID_END_HOUR * 60 - SNAP_MINUTES
  const snapped = Math.floor(minutes / SNAP_MINUTES) * SNAP_MINUTES
  return timeOfMinutes(Math.min(Math.max(snapped, lo), hi))
}

// ─── Mini calendario ────────────────────────────────────────────────────────

/** Los días que dibuja el mini calendario de un mes "yyyy-MM": semanas completas, lunes a domingo. */
export function monthGrid(month: string): string[] {
  const first = `${month}-01`
  const start = mondayOf(first)
  const days: string[] = []
  // 5 semanas siempre; una sexta solo si el mes todavía no terminó.
  for (let week = 0; week < 6; week++) {
    const monday = addDays(start, week * 7)
    if (week >= 5 && monthOf(monday) !== month) break
    for (let i = 0; i < 7; i++) days.push(addDays(monday, i))
  }
  return days
}

// ─── Google Calendar ────────────────────────────────────────────────────────

/** "hace un momento", "hace 2 min", "hace 3 h" o "hace 4 días". */
export function timeAgo(fromMs: number, nowMs: number): string {
  const mins = Math.max(0, Math.floor((nowMs - fromMs) / 60_000))
  if (mins < 1) return "hace un momento"
  if (mins < 60) return `hace ${mins} min`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `hace ${hours} h`
  const days = Math.floor(hours / 24)
  return days === 1 ? "hace 1 día" : `hace ${days} días`
}

/** "3 dic 2026" de un "yyyy-MM-dd". */
export const shortDate = (date: string) => `${dayNum(date)} ${monthName3(date)} ${date.slice(0, 4)}`

// ─── Detalle de la cita ───────────────────────────────────────────────────────

/** "30 min", "1 h", "1 h 30 min". */
export function durationText(minutes: number): string {
  if (minutes < 60) return `${minutes} min`
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return m ? `${h} h ${m} min` : `${h} h`
}

export type GoogleLine = { text: string; tone: "ok" | "warn" | "plain" }

/** Lo que dice el detalle de la cita sobre su copia en Google Calendar. */
export function googleLine(
  appt: { gcal_sync_enabled: boolean; gcal_sync_status: string },
  connection: "on" | "off" | "broken"
): GoogleLine {
  if (!appt.gcal_sync_enabled) return { text: "No se copia a tu Google Calendar", tone: "plain" }
  if (connection === "off") return { text: "Sin copia: Google Calendar no está conectado", tone: "plain" }
  if (connection === "broken") return { text: "Pendiente: se copia cuando reconectes", tone: "warn" }
  if (appt.gcal_sync_status === "synced") return { text: "Copiada en tu Google Calendar", tone: "ok" }
  return { text: "Pendiente: se copia cuando reconectes", tone: "warn" }
}

/** Aviso (toast) después de marcar una cita. `firstName` es el primer nombre del paciente. */
export function markNotice(target: "confirmed" | "completed" | "no_show", firstName: string): string {
  if (target === "confirmed") return `Marcaste la cita de ${firstName} como confirmada.`
  if (target === "completed") return `Marcaste que ${firstName} vino a la cita.`
  return `Marcaste que ${firstName} no vino a la cita.`
}
