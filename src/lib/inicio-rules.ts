// Reglas de texto de Inicio y del menú (rediseño): saludo, fecha, la línea de las
// citas de hoy y la etiqueta de la tarjeta "Próxima".
// Puro y autocontenido (sin directiva ni imports): recibe el día ("yyyy-MM-dd"), la
// hora ("HH:mm") y los minutos ya en la hora de Venezuela, que arma
// src/lib/inicio-time.ts. Tiene pruebas en scripts/unit.

const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"]
const DIAS_CORTOS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"]
const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]

/** Cita abierta (no cancelada) de hoy: minutos desde la medianoche, en Venezuela. */
export type DayAppointment = { start: number; end: number }

/** "09:30" → 570. */
export function toMinutes(time: string): number {
  const [h, m] = time.split(":").map(Number)
  return h * 60 + m
}

/** "15:30" → "3:30 PM" (como la agenda). */
export function time12(time: string): string {
  const [h, m] = time.split(":").map(Number)
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`
}

const minutesLabel = (minutes: number) =>
  time12(`${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`)

function weekday(isoDate: string): number {
  const [y, m, d] = isoDate.split("-").map(Number)
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay()
}

/** Buenos días de 5:00 a 11:59, buenas tardes de 12:00 a 18:59 y buenas noches el resto. */
export function greeting(time: string): string {
  const hour = Number(time.slice(0, 2))
  if (hour >= 5 && hour < 12) return "Buenos días"
  if (hour >= 12 && hour < 19) return "Buenas tardes"
  return "Buenas noches"
}

/** Primera palabra del nombre completo de la cuenta; "" si no hay nombre. */
export function firstName(fullName: string | null | undefined): string {
  return (fullName ?? "").trim().split(/\s+/)[0] ?? ""
}

/** "Buenos días, María": el saludo de la hora con el primer nombre. Sin nombre, solo "Buenos días". */
export function greetingLine(time: string, fullName: string | null | undefined): string {
  const name = firstName(fullName)
  return name ? `${greeting(time)}, ${name}` : greeting(time)
}

/** "Sábado 19 de diciembre": el día, sin año. */
export function dayLine(isoDate: string): string {
  const [, m, d] = isoDate.split("-").map(Number)
  return `${DIAS[weekday(isoDate)]} ${d} de ${MESES[m - 1]}`
}

/**
 * La línea debajo del saludo, según las citas de hoy (sin canceladas) y la hora:
 * sin citas, la primera, una en curso, las que quedan o ya terminaste.
 */
export function todayLine(appointments: DayAppointment[], nowMinutes: number): string {
  if (appointments.length === 0) return "No tienes citas hoy."

  const sorted = [...appointments].sort((a, b) => a.start - b.start)
  const inProgress = sorted.find((a) => a.start <= nowMinutes && nowMinutes < a.end)
  const upcoming = sorted.filter((a) => a.start > nowMinutes)
  const total = sorted.length

  if (inProgress) {
    const base = `En curso: tu cita de las ${minutesLabel(inProgress.start)}.`
    return upcoming.length ? `${base} Próxima: ${minutesLabel(upcoming[0].start)}.` : `${base} Es la última.`
  }
  if (upcoming.length === total) {
    return `Tienes ${total === 1 ? "1 cita" : `${total} citas`} hoy. La primera, a las ${minutesLabel(upcoming[0].start)}.`
  }
  if (upcoming.length > 0) {
    const left = upcoming.length === 1 ? "queda 1 cita" : `quedan ${upcoming.length} citas`
    return `Te ${left} hoy. Próxima: ${minutesLabel(upcoming[0].start)}.`
  }
  return `Terminaste ${total === 1 ? "tu cita" : `tus ${total} citas`} de hoy.`
}

/** "Hoy", "Mañana" o el día corto ("Lun 21") de una cita, visto desde `todayIso`. */
export function dayLabel(isoDate: string, todayIso: string): string {
  if (isoDate === todayIso) return "Hoy"
  const toUtc = (iso: string) => {
    const [y, m, d] = iso.split("-").map(Number)
    return Date.UTC(y, m - 1, d)
  }
  if (toUtc(isoDate) - toUtc(todayIso) === 24 * 60 * 60_000) return "Mañana"
  return `${DIAS_CORTOS[weekday(isoDate)]} ${Number(isoDate.slice(8))}`
}

/** Texto de la tarjeta "Próxima": "Hoy 11:00 AM", "Mañana 10:00 AM" o "Lun 21 10:00 AM". */
export function nextLabel(isoDate: string, time: string, todayIso: string): string {
  return `${dayLabel(isoDate, todayIso)} ${time12(time)}`
}
