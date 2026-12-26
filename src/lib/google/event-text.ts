import "server-only"
import { siteUrl } from "@/lib/auth"
import { calendarEventText, type CalendarEventText } from "@/lib/calendar-event-text"

/**
 * Título y descripción del evento de Google de una cita: iniciales del paciente y
 * link a la agenda, nunca el nombre completo ni el tratamiento (ver
 * calendar-event-text.ts). Si no hay URL de la app configurada, va sin link.
 */
export function appointmentEventText(patientName: string | null | undefined): CalendarEventText {
  let url: string | null = null
  try {
    url = siteUrl()
  } catch {
    url = null
  }
  return calendarEventText(patientName, url)
}
