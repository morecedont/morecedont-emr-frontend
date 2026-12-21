import "server-only"
import { cache } from "react"
import { prisma } from "@/lib/prisma"
import { venezuelaDayRange } from "@/lib/venezuela-time"

export type TodayAppointment = {
  id: string
  patientId: string
  patientName: string
  clinicName: string
  /** Motivo de la cita; null si no se escribió uno. */
  treatment: string | null
  /** Sin canceladas: esas no se cuentan ni se dibujan en Inicio. */
  status: "scheduled" | "confirmed" | "completed" | "no_show"
  /** Inicio y fin, ISO. */
  start: string
  end: string
}

// Citas de hoy (día de Venezuela) sin las canceladas, por hora. Las usan el encabezado,
// las tarjetas y la agenda de Inicio; `cache` hace que se lean una sola vez por request.
export const getTodayAppointments = cache(async (doctorId: string): Promise<TodayAppointment[]> => {
  const today = venezuelaDayRange()

  const rows = await prisma.appointments.findMany({
    where: {
      doctor_id: doctorId,
      scheduled_at: { gte: today.start, lt: today.end },
      status: { not: "cancelled" },
    },
    select: {
      id: true,
      patient_id: true,
      scheduled_at: true,
      duration_minutes: true,
      treatment_type: true,
      status: true,
      patient: { select: { full_name: true } },
      clinic: { select: { name: true } },
    },
    orderBy: { scheduled_at: "asc" },
  })

  return rows.map((a) => ({
    id: a.id,
    patientId: a.patient_id,
    patientName: a.patient.full_name,
    clinicName: a.clinic.name,
    treatment: a.treatment_type,
    status: a.status as TodayAppointment["status"],
    start: a.scheduled_at.toISOString(),
    end: new Date(a.scheduled_at.getTime() + a.duration_minutes * 60_000).toISOString(),
  }))
})
