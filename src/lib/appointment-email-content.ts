// Texto y HTML de los avisos de citas (agendada, cambiada, cancelada), para el
// paciente y para el doctor. Sin datos clínicos: ni el motivo ni las notas.
// Puro (sin imports): las fechas llegan ya escritas en hora de Venezuela.

export type AppointmentNoticeKind = "scheduled" | "rescheduled" | "cancelled"
export type AppointmentAudience = "patient" | "doctor"

export interface AppointmentWhen {
  /** "miércoles 16 de diciembre de 2026" */
  date: string
  /** "10:00 AM" */
  start: string
  /** "10:30 AM" */
  end: string
}

export interface AppointmentNoticeInput {
  kind: AppointmentNoticeKind
  audience: AppointmentAudience
  when: AppointmentWhen
  /** Fecha y hora de antes, solo en "rescheduled". */
  previous?: AppointmentWhen | null
  patientName: string
  /** Correo del paciente; null si no tiene (el aviso del doctor lo dice). */
  patientEmail: string | null
  doctorName: string
  clinicName: string
  clinicAddress?: string | null
  /** Va adjunto el .ics. */
  withCalendarFile: boolean
}

export interface AppointmentNotice {
  subject: string
  html: string
  text: string
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name.trim()
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const whenLine = (w: AppointmentWhen) => `${capitalize(w.date)}, de ${w.start} a ${w.end}`

export function buildAppointmentNotice(input: AppointmentNoticeInput): AppointmentNotice {
  const { kind, audience, when } = input
  const shortWhen = `${when.date}, ${when.start}`
  const forPatient = audience === "patient"

  let subject: string
  let title: string
  let intro: string
  if (forPatient) {
    subject =
      kind === "scheduled" ? `Tu cita: ${shortWhen}`
      : kind === "rescheduled" ? `Tu cita cambió: ${shortWhen}`
      : `Tu cita fue cancelada: ${shortWhen}`
    title =
      kind === "scheduled" ? "Tienes una cita"
      : kind === "rescheduled" ? "Tu cita cambió"
      : "Tu cita fue cancelada"
    intro =
      kind === "scheduled" ? `Hola, ${firstName(input.patientName)}. ${input.doctorName} te agendó una cita.`
      : kind === "rescheduled" ? `Hola, ${firstName(input.patientName)}. ${input.doctorName} cambió tu cita. Estos son los datos nuevos.`
      : `Hola, ${firstName(input.patientName)}. ${input.doctorName} canceló tu cita.`
  } else {
    subject =
      kind === "scheduled" ? `Cita agendada: ${input.patientName}, ${shortWhen}`
      : kind === "rescheduled" ? `Cita cambiada: ${input.patientName}, ${shortWhen}`
      : `Cita cancelada: ${input.patientName}, ${shortWhen}`
    title =
      kind === "scheduled" ? "Cita agendada"
      : kind === "rescheduled" ? "Cita cambiada"
      : "Cita cancelada"
    intro =
      kind === "scheduled" ? `Agendaste una cita con ${input.patientName}.`
      : kind === "rescheduled" ? `Cambiaste la cita con ${input.patientName}.`
      : `Cancelaste la cita con ${input.patientName}.`
  }

  const rows: [string, string][] = [
    ["Fecha", whenLine(when)],
    ...(kind === "rescheduled" && input.previous ? ([["Antes", whenLine(input.previous)]] as [string, string][]) : []),
    ["Lugar", input.clinicAddress ? `${input.clinicName}, ${input.clinicAddress}` : input.clinicName],
    forPatient ? ["Con", input.doctorName] : ["Paciente", input.patientName],
  ]

  const notes: string[] = []
  if (forPatient) {
    if (input.withCalendarFile) {
      notes.push(
        kind === "cancelled"
          ? "Abre el archivo adjunto para quitarla de tu calendario."
          : "Abre el archivo adjunto para agregarla a tu calendario."
      )
    }
    if (kind !== "cancelled") notes.push("Si no puedes ir, avísale a tu doctor.")
  } else {
    notes.push(
      input.patientEmail
        ? `Le avisamos a ${input.patientName} en ${input.patientEmail}.`
        : `${input.patientName} no tiene correo: no le llegó aviso.`
    )
    if (input.withCalendarFile) notes.push("El archivo adjunto actualiza tu calendario.")
  }

  const footnote = forPatient
    ? "Morecedont envía este correo de parte de tu doctor. No respondas a este correo: escríbele a tu doctor."
    : "Aviso automático de tu agenda en Morecedont."

  const text = [
    title,
    "",
    intro,
    "",
    ...rows.map(([k, v]) => `${k}: ${v}`),
    "",
    ...notes,
    "",
    footnote,
  ].join("\n")

  const rowsHtml = rows
    .map(
      ([k, v]) =>
        `<tr><td style="padding:6px 16px 6px 0;font-size:13px;color:#747687;vertical-align:top;white-space:nowrap;">${escapeHtml(k)}</td><td style="padding:6px 0;font-size:15px;color:#171c23;${k === "Antes" ? "text-decoration:line-through;color:#747687;" : "font-weight:600;"}">${escapeHtml(v)}</td></tr>`
    )
    .join("")
  const notesHtml = notes
    .map((n) => `<p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#171c23;">${escapeHtml(n)}</p>`)
    .join("")
  const accent = kind === "cancelled" ? "#ba1a1a" : "#224bdd"

  const html = `<!doctype html><html lang="es"><body style="margin:0;padding:24px;background:#eaeef9;font-family:Inter,Arial,sans-serif;">
<div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:12px;padding:32px;">
<p style="margin:0 0 24px;font-family:Manrope,Arial,sans-serif;font-weight:800;font-size:20px;color:#224bdd;">Morecedont</p>
<h1 style="margin:0 0 16px;font-family:Manrope,Arial,sans-serif;font-size:22px;color:${accent};">${escapeHtml(title)}</h1>
<p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#171c23;">${escapeHtml(intro)}</p>
<table role="presentation" style="border-collapse:collapse;margin:0 0 20px;background:#f4f6fb;border-radius:10px;width:100%;"><tr><td style="padding:12px 16px;"><table role="presentation" style="border-collapse:collapse;">${rowsHtml}</table></td></tr></table>
${notesHtml}
<p style="margin:24px 0 0;font-size:12px;line-height:1.5;color:#747687;">${escapeHtml(footnote)}</p>
</div></body></html>`

  return { subject, html, text }
}
