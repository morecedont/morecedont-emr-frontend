import "server-only"
import { prisma } from "@/lib/prisma"
import { venezuelaDayRange } from "@/lib/venezuela-time"

export type SidebarNextAppointment = {
  id: string
  /** Instante de inicio, ISO (el cliente lo compara con la hora para esconderla al empezar). */
  scheduledAt: string
  patientName: string
  /** Motivo de la cita; null si no se escribió uno. */
  treatment: string | null
}

export type SidebarData = {
  /** Citas de hoy (hora de Venezuela) sin contar las canceladas. */
  todayCount: number
  /** Próxima cita abierta que todavía no empieza; null si no hay. */
  next: SidebarNextAppointment | null
}

// Lo que muestra el menú lateral: el contador "N hoy" de Agenda y la tarjeta "Próxima".
// Cita abierta = agendada o confirmada. Canceladas, completadas y las que no vino no cuentan.
export async function getSidebarData(doctorId: string, now: Date = new Date()): Promise<SidebarData> {
  const day = venezuelaDayRange(now)

  const [todayCount, next] = await Promise.all([
    prisma.appointments.count({
      where: {
        doctor_id: doctorId,
        scheduled_at: { gte: day.start, lt: day.end },
        status: { not: "cancelled" },
      },
    }),
    prisma.appointments.findFirst({
      where: {
        doctor_id: doctorId,
        scheduled_at: { gt: now },
        status: { in: ["scheduled", "confirmed"] },
      },
      orderBy: { scheduled_at: "asc" },
      select: {
        id: true,
        scheduled_at: true,
        treatment_type: true,
        patient: { select: { full_name: true } },
      },
    }),
  ])

  return {
    todayCount,
    next: next
      ? {
          id: next.id,
          scheduledAt: next.scheduled_at.toISOString(),
          patientName: next.patient.full_name,
          treatment: next.treatment_type,
        }
      : null,
  }
}
