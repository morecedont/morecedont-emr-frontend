// Archivo de calendario (.ics, RFC 5545) que va adjunto en los correos de citas.
// Sirve para Google, Outlook y Apple: con el mismo UID y un SEQUENCE mayor, el
// cliente actualiza o cancela el evento que ya tenía en vez de crear otro.
// Puro (sin imports): se prueba en scripts/unit.

export type IcsMethod = "REQUEST" | "CANCEL"

export interface AppointmentIcsInput {
  /** Id de la cita: el evento es siempre el mismo aunque cambie la hora. */
  appointmentId: string
  /** Sube con cada cambio de la cita (ver appointmentSequence). */
  sequence: number
  method: IcsMethod
  start: Date
  durationMinutes: number
  summary: string
  location?: string | null
  description?: string | null
  organizer: { name: string; email: string }
  attendee: { name: string; email: string }
  /** Momento en que se arma el archivo (DTSTAMP). */
  now?: Date
}

const CRLF = "\r\n"

/** SEQUENCE a partir de la fila: 0 al crearla, y crece con cada updated_at. */
export function appointmentSequence(createdAt: Date, updatedAt: Date): number {
  return Math.max(0, Math.floor((updatedAt.getTime() - createdAt.getTime()) / 1000))
}

/** Fecha en UTC: 20261216T140000Z. */
function utc(d: Date): string {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")
}

/** Texto escapado según RFC 5545 (barra, punto y coma, coma y saltos de línea). */
function text(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n")
}

/** Nombre para CN: sin comillas ni caracteres de control. */
function cn(value: string): string {
  return `"${value.replace(/["\r\n]/g, "").trim()}"`
}

/** Corta las líneas a 75 bytes; las que siguen empiezan con un espacio. */
function fold(line: string): string {
  const bytes = new TextEncoder()
  if (bytes.encode(line).length <= 75) return line
  const parts: string[] = []
  let current = ""
  for (const ch of line) {
    const limit = parts.length === 0 ? 75 : 74
    if (bytes.encode(current + ch).length > limit) {
      parts.push(current)
      current = ch
    } else {
      current += ch
    }
  }
  parts.push(current)
  return parts.join(`${CRLF} `)
}

export function buildAppointmentIcs(input: AppointmentIcsInput): string {
  const end = new Date(input.start.getTime() + input.durationMinutes * 60_000)
  const cancelled = input.method === "CANCEL"
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Morecedont//Citas//ES",
    "CALSCALE:GREGORIAN",
    `METHOD:${input.method}`,
    "BEGIN:VEVENT",
    `UID:${input.appointmentId}@morecedont.online`,
    `SEQUENCE:${input.sequence}`,
    `DTSTAMP:${utc(input.now ?? new Date())}`,
    `DTSTART:${utc(input.start)}`,
    `DTEND:${utc(end)}`,
    `SUMMARY:${text(input.summary)}`,
    ...(input.location ? [`LOCATION:${text(input.location)}`] : []),
    ...(input.description ? [`DESCRIPTION:${text(input.description)}`] : []),
    `ORGANIZER;CN=${cn(input.organizer.name)}:mailto:${input.organizer.email}`,
    `ATTENDEE;CN=${cn(input.attendee.name)};ROLE=REQ-PARTICIPANT;PARTSTAT=${cancelled ? "DECLINED" : "ACCEPTED"};RSVP=FALSE:mailto:${input.attendee.email}`,
    `STATUS:${cancelled ? "CANCELLED" : "CONFIRMED"}`,
    "TRANSP:OPAQUE",
    "END:VEVENT",
    "END:VCALENDAR",
  ]
  return lines.map(fold).join(CRLF) + CRLF
}
