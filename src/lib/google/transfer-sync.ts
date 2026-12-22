import "server-only"
import { prisma } from "@/lib/prisma"
import { appointmentEventText } from "@/lib/google/event-text"
import {
  createCalendarEvent,
  deleteCalendarEvent,
  isGoogleConnected,
} from "./calendar"

// Google Calendar después de traspasar un paciente. Las citas futuras ya cambiaron
// de doctor en la base (en la misma transacción del traspaso); acá se saca cada
// evento del calendario del doctor anterior y se crea en el del nuevo. Nada lanza:
// si Google falla, el traspaso queda hecho y el error, en appointment_sync_log.

export interface MovedAppointment {
  id: string
  /** Evento que la cita tenía en el calendario del doctor anterior. */
  previousEventId: string | null
}

async function logSync(
  appointmentId: string,
  operation: "create" | "delete",
  status: "ok" | "error",
  errorMessage?: string
): Promise<void> {
  try {
    await prisma.appointment_sync_log.create({
      data: {
        appointment_id: appointmentId,
        operation,
        direction: "push",
        status,
        error_message: errorMessage ?? null,
      },
    })
  } catch {
    /* el log es accesorio */
  }
}

export async function syncTransferredAppointments(
  fromDoctorId: string,
  toDoctorId: string,
  moved: MovedAppointment[]
): Promise<void> {
  if (moved.length === 0) return
  try {
    const [fromConnected, toConnected] = await Promise.all([
      isGoogleConnected(fromDoctorId),
      isGoogleConnected(toDoctorId),
    ])

    for (const m of moved) {
      if (fromConnected && m.previousEventId) {
        const res = await deleteCalendarEvent(fromDoctorId, m.previousEventId)
        await logSync(m.id, "delete", "ok" in res ? "ok" : "error", "error" in res ? res.error : undefined)
      }
    }

    // Sin Google conectado, las citas quedan "pending" y se suben cuando el doctor
    // nuevo lo conecte (syncPendingAppointments).
    if (!toConnected) return

    const rows = await prisma.appointments.findMany({
      where: { id: { in: moved.map((m) => m.id) }, gcal_sync_enabled: true },
      include: { patient: { select: { full_name: true, email: true } } },
    })
    for (const a of rows) {
      const res = await createCalendarEvent(toDoctorId, {
        // Sin el nombre completo ni el tratamiento (ver lib/calendar-event-text.ts).
        ...appointmentEventText(a.patient.full_name),
        startISO: a.scheduled_at.toISOString(),
        durationMinutes: a.duration_minutes,
      })
      if ("eventId" in res) {
        await prisma.appointments.update({
          where: { id: a.id },
          data: { gcal_event_id: res.eventId, gcal_sync_status: "synced" },
        })
        await logSync(a.id, "create", "ok")
      } else {
        await prisma.appointments.update({
          where: { id: a.id },
          data: { gcal_sync_status: "error" },
        })
        await logSync(a.id, "create", "error", res.error)
      }
    }
  } catch (err) {
    console.error("syncTransferredAppointments:", err)
  }
}
