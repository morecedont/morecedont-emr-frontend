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
