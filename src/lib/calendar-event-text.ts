// Texto de los eventos de Google Calendar de las citas. Puro: lo usan
// actions/appointments.ts, google/transfer-sync.ts y scripts/unit/calendar-event-text.test.ts.
//
// El calendario de Google es de un tercero, se sincroniza con el teléfono del
// doctor y a veces se comparte con la secretaria o la familia. Por eso el evento
// no lleva el nombre completo del paciente ni el tratamiento: solo las iniciales,
// y el detalle se ve en Morecedont.

/** Iniciales de un nombre: "Juan Pérez García" → "J. P.". Como mucho dos. */
export function nameInitials(fullName: string | null | undefined): string {
  const words = (fullName ?? "")
    .trim()
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}]/gu, ""))
    .filter(Boolean)
  return words
    .slice(0, 2)
    .map((w) => `${w[0].toLocaleUpperCase("es")}.`)
    .join(" ")
}

export type CalendarEventText = { summary: string; description: string }

/** Título y descripción del evento. `appUrl`: origen de la app, para el link a la agenda. */
export function calendarEventText(patientName: string | null | undefined, appUrl?: string | null): CalendarEventText {
  const initials = nameInitials(patientName)
  return {
    summary: initials ? `Cita Morecedont · ${initials}` : "Cita Morecedont",
    description: appUrl
      ? `Los datos de la cita y del paciente están en Morecedont: ${appUrl.replace(/\/+$/, "")}/agenda`
      : "Los datos de la cita y del paciente están en Morecedont.",
  }
}
