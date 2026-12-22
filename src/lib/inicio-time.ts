// Adaptador de src/lib/inicio-rules.ts: pasa instantes (Date) a la hora de Venezuela,
// que es lo que esas reglas esperan. Puro: se usa desde el servidor y el cliente.

import { dayLabel, dayLine, greetingLine, nextLabel, toMinutes, todayLine, type DayAppointment } from "./inicio-rules"
import { venezuelaParts } from "./venezuela-time"

/** Saludo con el primer nombre, fecha, hora y la línea de las citas de hoy, vistos desde `now`. */
export function inicioHeader(appointments: { start: Date; end: Date }[], now: Date, fullName: string | null | undefined) {
  const { date, time } = venezuelaParts(now)
  const day: DayAppointment[] = appointments.map((a) => ({
    start: toMinutes(venezuelaParts(a.start).time),
    end: toMinutes(venezuelaParts(a.end).time),
  }))
  return {
    greeting: greetingLine(time, fullName),
    dayLine: dayLine(date),
    time,
    line: todayLine(day, toMinutes(time)),
  }
}

/** "Hoy 11:00 AM", "Mañana 10:00 AM" o "Lun 21 10:00 AM" para la tarjeta "Próxima". */
export function nextAppointmentLabel(start: Date, now: Date) {
  const s = venezuelaParts(start)
  return nextLabel(s.date, s.time, venezuelaParts(now).date)
}

/** "Hoy", "Mañana" o "Lun 21". */
export function appointmentDayLabel(start: Date, now: Date) {
  return dayLabel(venezuelaParts(start).date, venezuelaParts(now).date)
}
