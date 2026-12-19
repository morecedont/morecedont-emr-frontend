import { prisma } from "@/lib/prisma"
import { venezuelaDayRange } from "@/lib/venezuela-time"
import ClinicalTimeline from "./ClinicalTimeline"
import type { Appointment } from "@/types/appointments"

export default async function TodayAgendaServer({ doctorId }: { doctorId: string }) {
  // "Hoy" en la hora de Venezuela: el servidor (Vercel) corre en UTC.
  const today = venezuelaDayRange()

  const raw = await prisma.appointments.findMany({
    where: {
      doctor_id: doctorId,
      scheduled_at: { gte: today.start, lt: today.end },
    },
    include: {
      patient: { select: { full_name: true, email: true } },
      clinic: { select: { name: true } },
    },
    orderBy: { scheduled_at: "asc" },
  })

  const appointments: Appointment[] = raw.map((a) => ({
    id: a.id,
    patient_id: a.patient_id,
    clinic_id: a.clinic_id,
    scheduled_at: a.scheduled_at.toISOString(),
    duration_minutes: a.duration_minutes,
    treatment_type: a.treatment_type,
    notes: a.notes,
    status: a.status as Appointment["status"],
    gcal_event_id: a.gcal_event_id,
    gcal_sync_status: a.gcal_sync_status as Appointment["gcal_sync_status"],
    gcal_sync_enabled: a.gcal_sync_enabled,
    patient: { full_name: a.patient.full_name, email: a.patient.email },
    clinic: { name: a.clinic.name },
  }))

  return <ClinicalTimeline appointments={appointments} />
}
