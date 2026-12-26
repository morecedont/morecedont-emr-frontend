// Reglas de una cita: duración, fecha y cruces con otras citas.
// Puras (sin Prisma ni Next) para poder probarlas con `npm run test:unit`.

export const DEFAULT_DURATION_MINUTES = 30
export const MIN_DURATION_MINUTES = 15
export const MAX_DURATION_MINUTES = 240
/** Margen para no rechazar una cita que se guarda unos minutos tarde. */
export const PAST_TOLERANCE_MINUTES = 15

export type AppointmentTimeInput = {
  scheduledAt: string
  durationMinutes?: number | null
}

export type AppointmentTimeResult =
  | { error: string }
  | { when: Date; durationMinutes: number }

/**
 * Valida la fecha y la duración de una cita.
 * `previousScheduledAt`: al editar, si la hora no cambió no se exige que sea
 * futura (se puede corregir la nota o la clínica de una cita que ya pasó).
 */
export function validateAppointmentTime(
  input: AppointmentTimeInput,
  now: Date = new Date(),
  previousScheduledAt?: Date | null
): AppointmentTimeResult {
  const when = new Date(input.scheduledAt)
  if (!input.scheduledAt || isNaN(when.getTime())) {
    return { error: "Fecha u hora inválida" }
  }

  const raw = input.durationMinutes
  const durationMinutes = raw == null ? DEFAULT_DURATION_MINUTES : raw
  if (
    !Number.isInteger(durationMinutes) ||
    durationMinutes < MIN_DURATION_MINUTES ||
    durationMinutes > MAX_DURATION_MINUTES
  ) {
    return { error: "La duración tiene que estar entre 15 minutos y 4 horas" }
  }

  const unchanged =
    previousScheduledAt != null && previousScheduledAt.getTime() === when.getTime()
  const limit = now.getTime() - PAST_TOLERANCE_MINUTES * 60_000
  if (!unchanged && when.getTime() < limit) {
    return { error: "La fecha y la hora ya pasaron. Elige una hora futura." }
  }

  return { when, durationMinutes }
}

export type TimedAppointment = {
  id: string
  scheduled_at: Date
  duration_minutes: number
}

/** Citas que se cruzan con [start, start + duración). Tocarse en el borde no cuenta. */
export function findOverlaps<T extends TimedAppointment>(
  start: Date,
  durationMinutes: number,
  others: T[],
  ignoreId?: string
): T[] {
  const s = start.getTime()
  const e = s + durationMinutes * 60_000
  return others.filter((o) => {
    if (o.id === ignoreId) return false
    const os = o.scheduled_at.getTime()
    const oe = os + o.duration_minutes * 60_000
    return s < oe && os < e
  })
}

export function overlapWarning(count: number): string | undefined {
  if (count <= 0) return undefined
  return count === 1
    ? "Ojo: esta cita se cruza con otra que ya tienes a esa hora."
    : `Ojo: esta cita se cruza con ${count} citas que ya tienes a esa hora.`
}

// ─── Estado de la cita ────────────────────────────────────────────────────────

export type AppointmentStatusValue = "scheduled" | "confirmed" | "cancelled" | "completed" | "no_show"
/** Los estados que el doctor puede poner a mano desde el detalle de la cita. */
export type MarkableStatus = "confirmed" | "completed" | "no_show"

export const MARKABLE_STATUSES: readonly MarkableStatus[] = ["confirmed", "completed", "no_show"]

/** Una cita ya empezó cuando su hora de inicio es ahora o antes. */
export function hasStarted(scheduledAt: Date, now: Date = new Date()): boolean {
  return scheduledAt.getTime() <= now.getTime()
}

/**
 * Qué puede hacer el doctor con una cita, según su estado y la hora:
 * - "upcoming": todavía no empieza (y sigue abierta): cancelar, cambiar y, si está Agendada, confirmarla.
 * - "mark": ya empezó y sigue abierta: marcar si vino o no.
 * - "marked": ya está Completada o No vino: se puede corregir.
 * - "closed": cancelada, no hay nada que hacer.
 */
export type AppointmentPhase = "upcoming" | "mark" | "marked" | "closed"

export function appointmentPhase(status: AppointmentStatusValue, scheduledAt: Date, now: Date = new Date()): AppointmentPhase {
  if (status === "cancelled") return "closed"
  if (status === "completed" || status === "no_show") return "marked"
  return hasStarted(scheduledAt, now) ? "mark" : "upcoming"
}

/**
 * ¿Se puede pasar de `current` a `target`? Se comprueba en la action, no solo en la pantalla:
 * - `confirmed`: solo una cita Agendada que todavía no empieza (el paciente confirmó por teléfono).
 * - `completed` y `no_show`: solo si la cita ya empezó. Si ya estaba marcada, se puede cambiar de una a otra.
 * - Una cita cancelada no se toca.
 */
export function validateStatusChange(input: {
  current: AppointmentStatusValue
  target: string
  scheduledAt: Date
  now?: Date
}): { error: string } | { ok: true } {
  const { current, target, scheduledAt, now = new Date() } = input
  if (!(MARKABLE_STATUSES as readonly string[]).includes(target)) return { error: "Estado no válido." }
  if (current === "cancelled") return { error: "Esa cita está cancelada." }
  if (current === target) return { error: "La cita ya está marcada así." }
  const started = hasStarted(scheduledAt, now)
  if (target === "confirmed") {
    if (current !== "scheduled") return { error: "Solo se confirma una cita agendada." }
    if (started) return { error: "Esa cita ya empezó. Márcala como completada o como que no vino." }
    return { ok: true }
  }
  if (!started) return { error: "Esa cita todavía no empieza." }
  return { ok: true }
}

/** Si cambia la fecha o la hora de una cita Confirmada, vuelve a Agendada: hay que confirmarla otra vez. */
export function statusAfterEdit(current: AppointmentStatusValue, moved: boolean): AppointmentStatusValue {
  return current === "confirmed" && moved ? "scheduled" : current
}
