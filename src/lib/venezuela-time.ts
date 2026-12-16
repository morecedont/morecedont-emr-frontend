// Fecha y hora de la app (agenda, Inicio, Pacientes, correos) en la hora de
// Venezuela, no en la del navegador ni la del servidor. Una computadora con otra zona (por ejemplo Argentina, UTC-3)
// mostraría las citas una hora corridas; el servidor en Vercel corre en UTC.
// Puro (sin directiva): se importa desde el servidor y el cliente.
// Venezuela está en UTC-4 todo el año (sin horario de verano desde 2016).

export const VENEZUELA_TIME_ZONE = "America/Caracas"
const OFFSET = "-04:00"

const fmt = new Intl.DateTimeFormat("en-CA", {
  timeZone: VENEZUELA_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
})

/** Día ("yyyy-MM-dd") y hora ("HH:mm") de un instante, en Venezuela. */
export function venezuelaParts(date: Date): { date: string; time: string } {
  const p: Record<string, string> = {}
  for (const part of fmt.formatToParts(date)) p[part.type] = part.value
  return { date: `${p.year}-${p.month}-${p.day}`, time: `${p.hour}:${p.minute}` }
}

/** "yyyy-MM-dd" del instante en Venezuela. Sin argumento: hoy. */
export const venezuelaDate = (date: Date = new Date()) => venezuelaParts(date).date

/** "HH:mm" del instante en Venezuela. Sin argumento: ahora. */
export const venezuelaTime = (date: Date = new Date()) => venezuelaParts(date).time

/** Instante de un día ("yyyy-MM-dd") y una hora ("HH:mm") de Venezuela. */
export function fromVenezuela(date: string, time = "00:00"): Date {
  return new Date(`${date}T${time}:00${OFFSET}`)
}

/** Inicio (incluido) y fin (excluido) del día de `date` en Venezuela. Sin argumento: hoy. */
export function venezuelaDayRange(date: Date = new Date()): { start: Date; end: Date } {
  const start = fromVenezuela(venezuelaDate(date))
  return { start, end: new Date(start.getTime() + 24 * 60 * 60_000) }
}

/** Inicio del mes de `date` en Venezuela, corrido `monthOffset` meses (-1 = el mes anterior). */
export function venezuelaMonthStart(date: Date = new Date(), monthOffset = 0): Date {
  const [y, m] = venezuelaDate(date).split("-").map(Number)
  const index = y * 12 + (m - 1) + monthOffset
  const year = Math.floor(index / 12)
  const month = String((index % 12) + 1).padStart(2, "0")
  return fromVenezuela(`${year}-${month}-01`)
}

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"]
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]

/** "miércoles 16 de diciembre de 2026", el día en Venezuela. */
export function venezuelaLongDate(date: Date): string {
  const [y, m, d] = venezuelaDate(date).split("-").map(Number)
  const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return `${DIAS[weekday]} ${d} de ${MESES[m - 1]} de ${y}`
}

/** "10:00 AM", la hora en Venezuela (como la muestra la agenda). */
export function venezuelaTime12(date: Date): string {
  const [h, m] = venezuelaTime(date).split(":").map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`
}
