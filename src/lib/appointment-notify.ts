import "server-only"
import { prisma } from "@/lib/prisma"
import { enforceRateLimit } from "@/lib/audit"
import { WINDOW_1_HOUR } from "@/lib/rate-limit"
import { isGoogleConnected } from "@/lib/google/calendar"
import { sendAppointmentEmail } from "@/lib/resend"
import { appointmentSequence, buildAppointmentIcs } from "@/lib/appointment-ics"
import {
  buildAppointmentNotice,
  type AppointmentAudience,
  type AppointmentNoticeKind,
  type AppointmentWhen,
} from "@/lib/appointment-email-content"
import { venezuelaLongDate, venezuelaTime12 } from "@/lib/venezuela-time"

// Avisos por correo de las citas, al doctor (correo de su cuenta) y al paciente
// (si tiene correo). Nunca lanza: la cita ya quedó guardada y un correo que no
// sale no la revierte. Los errores van al log sin el correo de nadie.

/** Avisos por doctor por hora: que la agenda no sirva para mandar correos masivos. */
export const APPOINTMENT_NOTICES_PER_HOUR = 40

export interface NotifyAppointmentOptions {
  kind: AppointmentNoticeKind
  appointmentId: string
  doctorId: string
  /** Hora y duración de antes, para "rescheduled". */
  previous?: { scheduled_at: Date; duration_minutes: number } | null
  /** A quién avisar. Por defecto, a los dos. */
  audiences?: AppointmentAudience[]
  /** Paciente al que avisar si no es el de la cita (al cambiar el paciente de una cita). */
  patient?: { full_name: string; email: string | null } | null
  /** La cita leída antes de borrarla: al eliminar ya no está en la base. */
  snapshot?: AppointmentForNotice | null
}

const appointmentForNoticeSelect = {
  id: true,
  doctor_id: true,
  scheduled_at: true,
  duration_minutes: true,
  created_at: true,
  updated_at: true,
  gcal_sync_enabled: true,
  patient: { select: { full_name: true, email: true } },
  clinic: { select: { name: true, address: true } },
} as const

export type AppointmentForNotice = NonNullable<
  Awaited<ReturnType<typeof loadAppointmentForNotice>>
>

/** Lo que el aviso necesita de la cita. Para leerla antes de borrarla. */
export async function loadAppointmentForNotice(appointmentId: string) {
  return prisma.appointments.findUnique({
    where: { id: appointmentId },
    select: appointmentForNoticeSelect,
  })
}

function whenOf(start: Date, durationMinutes: number): AppointmentWhen {
  const end = new Date(start.getTime() + durationMinutes * 60_000)
  return { date: venezuelaLongDate(start), start: venezuelaTime12(start), end: venezuelaTime12(end) }
}

/** Solo se avisa de citas activas que todavía no pasaron. */
export function shouldNotifyAppointment(
  a: { status: string; scheduled_at: Date },
  now: Date = new Date()
): boolean {
  return (a.status === "scheduled" || a.status === "confirmed") && a.scheduled_at > now
}

export async function notifyAppointment(opts: NotifyAppointmentOptions): Promise<void> {
  try {
    const audiences = opts.audiences ?? ["patient", "doctor"]
    const appt = opts.snapshot ?? (await loadAppointmentForNotice(opts.appointmentId))
    if (!appt || appt.doctor_id !== opts.doctorId) return

    const doctor = await prisma.profiles.findUnique({
      where: { id: opts.doctorId },
      select: { full_name: true, email: true },
    })
    if (!doctor) return

    const patient = opts.patient ?? appt.patient
    const sendToPatient = audiences.includes("patient") && !!patient.email
    const sendToDoctor = audiences.includes("doctor") && !!doctor.email
    if (!sendToPatient && !sendToDoctor) return

    const limited = await enforceRateLimit(
      [
        {
          scope: "appointment-email:doctor",
          value: opts.doctorId,
          limit: APPOINTMENT_NOTICES_PER_HOUR,
          windowSeconds: WINDOW_1_HOUR,
        },
      ],
      { actorId: opts.doctorId, targetId: appt.id }
    )
    if (limited) {
      console.warn("notifyAppointment: límite de avisos por hora, no se envía", appt.id)
      return
    }

    const when = whenOf(appt.scheduled_at, appt.duration_minutes)
    const previous = opts.previous ? whenOf(opts.previous.scheduled_at, opts.previous.duration_minutes) : null
    const method = opts.kind === "cancelled" ? "CANCEL" : "REQUEST"
    const sequence = appointmentSequence(appt.created_at, appt.updated_at)
    const location = appt.clinic.address ? `${appt.clinic.name}, ${appt.clinic.address}` : appt.clinic.name
    const ics = (attendee: { name: string; email: string }, summary: string) => ({
      method,
      content: buildAppointmentIcs({
        appointmentId: appt.id,
        sequence,
        method,
        start: appt.scheduled_at,
        durationMinutes: appt.duration_minutes,
        summary,
        location,
        organizer: { name: doctor.full_name, email: doctor.email },
        attendee,
      }),
    }) as const

    const base = {
      kind: opts.kind,
      when,
      previous,
      patientName: patient.full_name,
      patientEmail: patient.email,
      doctorName: doctor.full_name,
      clinicName: appt.clinic.name,
      clinicAddress: appt.clinic.address,
    }

    if (sendToPatient && patient.email) {
      const notice = buildAppointmentNotice({ ...base, audience: "patient", withCalendarFile: true })
      try {
        await sendAppointmentEmail({
          to: patient.email,
          ...notice,
          ics: ics({ name: patient.full_name, email: patient.email }, `Cita con ${doctor.full_name}`),
        })
      } catch (err) {
        console.error("notifyAppointment (paciente):", appt.id, err instanceof Error ? err.message : err)
      }
    }

    if (sendToDoctor) {
      // Si la cita ya va a su Google Calendar, el .ics la duplicaría allí.
      const inGoogle = appt.gcal_sync_enabled && (await isGoogleConnected(opts.doctorId))
      const notice = buildAppointmentNotice({ ...base, audience: "doctor", withCalendarFile: !inGoogle })
      try {
        await sendAppointmentEmail({
          to: doctor.email,
          ...notice,
          ics: inGoogle ? null : ics({ name: doctor.full_name, email: doctor.email }, `Cita: ${patient.full_name}`),
        })
      } catch (err) {
        console.error("notifyAppointment (doctor):", appt.id, err instanceof Error ? err.message : err)
      }
    }
  } catch (err) {
    console.error("notifyAppointment:", opts.appointmentId, err instanceof Error ? err.message : err)
  }
}
