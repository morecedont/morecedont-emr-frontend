import "server-only"

import { prisma } from "@/lib/prisma"
import type { Appointment } from "@/types/appointments"

// Las citas que siguen del doctor: el modal "Agendar cita" las usa para avisar
// cruces de horario cuando se abre fuera de la agenda.
export async function getUpcomingAppointments(doctorId: string, now: Date = new Date()): Promise<Appointment[]> {
  const rows = await prisma.appointments.findMany({
    where: {
      doctor_id: doctorId,
      status: { in: ["scheduled", "confirmed"] },
      scheduled_at: { gte: new Date(now.getTime() - 4 * 3_600_000), lt: new Date(now.getTime() + 90 * 86_400_000) },
    },
    include: { patient: { select: { full_name: true, email: true } }, clinic: { select: { name: true } } },
    orderBy: { scheduled_at: "asc" },
    take: 300,
  })

  return rows.map((a) => ({
    id: a.id,
    patient_id: a.patient_id,
    clinic_id: a.clinic_id,
    scheduled_at: a.scheduled_at.toISOString(),
    duration_minutes: a.duration_minutes,
    treatment_type: a.treatment_type,
    notes: a.notes,
    status: a.status,
    gcal_event_id: a.gcal_event_id,
    gcal_sync_status: a.gcal_sync_status,
    gcal_sync_enabled: a.gcal_sync_enabled,
    patient: { full_name: a.patient.full_name, email: a.patient.email },
    clinic: { name: a.clinic.name },
  }))
}
