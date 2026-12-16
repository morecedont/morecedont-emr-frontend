// Días y meses en la hora de los doctores (Venezuela), no en la del servidor.
// En Vercel el servidor corre en UTC: "hoy" calculado con setHours(0, 0, 0, 0)
// empieza a las 8:00 p. m. del día anterior en Venezuela.
// Puro (sin directiva): se puede importar desde el servidor y el cliente.

export const APP_TIME_ZONE = "America/Caracas"

type Parts = { year: number; month: number; day: number; hour: number; minute: number; second: number }

function partsIn(date: Date, timeZone: string): Parts {
  const out: Record<string, number> = {}
  for (const p of new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date)) {
    if (p.type !== "literal") out[p.type] = Number(p.value)
  }
  return out as Parts
}

// Diferencia entre la hora local de la zona y UTC en ese instante, en ms.
function offsetMs(date: Date, timeZone: string): number {
  const p = partsIn(date, timeZone)
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
  return asUtc - Math.floor(date.getTime() / 1000) * 1000
}

// Instante en que empieza ese día/mes de calendario en la zona.
function zonedMidnight(year: number, month: number, day: number, timeZone: string): Date {
  const guess = Date.UTC(year, month - 1, day)
  const first = guess - offsetMs(new Date(guess), timeZone)
  // Segunda pasada por si el desfase cambia ese día (horario de verano).
  return new Date(guess - offsetMs(new Date(first), timeZone))
}

/** Inicio (incluido) y fin (excluido) del día de `date` en la zona. */
export function dayRangeInZone(date: Date = new Date(), timeZone: string = APP_TIME_ZONE) {
  const p = partsIn(date, timeZone)
  const start = zonedMidnight(p.year, p.month, p.day, timeZone)
  const next = partsIn(new Date(start.getTime() + 36 * 3600 * 1000), timeZone)
  const end = zonedMidnight(next.year, next.month, next.day, timeZone)
  return { start, end }
}

/** Inicio del mes de `date` en la zona, corrido `monthOffset` meses (-1 = el mes anterior). */
export function startOfMonthInZone(
  date: Date = new Date(),
  monthOffset = 0,
  timeZone: string = APP_TIME_ZONE,
): Date {
  const p = partsIn(date, timeZone)
  const index = p.year * 12 + (p.month - 1) + monthOffset
  return zonedMidnight(Math.floor(index / 12), (index % 12) + 1, 1, timeZone)
}
