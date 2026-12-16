// Fecha y hora de la agenda en la hora de Venezuela, no en la del navegador ni la
// del servidor. Una computadora con otra zona (por ejemplo Argentina, UTC-3)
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
