import { redirect } from "next/navigation"
import { fromVenezuela, venezuelaDate } from "@/lib/venezuela-time"
import { requireActiveProfile } from "@/lib/session"
import { prisma } from "@/lib/prisma"
import { endOf, monthOf, shiftMonthKey, upcomingAppts } from "@/lib/agenda-rules"
import type { Appointment } from "@/types/appointments"
import { getGoogleConnection } from "@/lib/google/calendar"
import AgendaClient from "./components/AgendaClient"

export const dynamic = "force-dynamic"

/** Día "yyyy-MM-dd" pedido (cualquiera válido) o hoy en Venezuela. */
function resolveDate(raw: string | undefined, fallback: string): string {
  if (!raw || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) return fallback
  const probe = new Date(`${raw}T00:00:00Z`)
  return Number.isNaN(probe.getTime()) || probe.toISOString().slice(0, 10) !== raw ? fallback : raw
}

const SELECT = {
  patient: { select: { full_name: true, email: true, id_number: true, phone: true } },
  clinic: { select: { name: true } },
} as const

type Row = Awaited<ReturnType<typeof loadRows>>[number]

function loadRows(doctorId: string, from: Date, to: Date, opts: { take?: number; onlyOpen?: boolean } = {}) {
  return prisma.appointments.findMany({
    relationLoadStrategy: "join",
    where: {
      doctor_id: doctorId,
      status: opts.onlyOpen ? { in: ["scheduled", "confirmed"] } : { not: "cancelled" },
      scheduled_at: { gte: from, lt: to },
    },
    include: SELECT,
    orderBy: { scheduled_at: "asc" },
    take: opts.take,
  })
}

// Objetos planos serializables para los Client Components.
const serialize = (a: Row): Appointment => ({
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
  patient: { full_name: a.patient.full_name, email: a.patient.email, id_number: a.patient.id_number, phone: a.patient.phone },
  clinic: { name: a.clinic.name },
})

export default async function AgendaPage({
  searchParams,
}: {
  searchParams: Promise<{ date?: string; view?: string }>
}) {
  const profile = await requireActiveProfile()
  if (!profile) redirect("/login")

  const now = new Date()
  const today = venezuelaDate(now)
  const params = await searchParams
  const date = resolveDate(params.date, today)
  const view = params.view === "day" ? "day" : "week"

  // El mes del día elegido y sus vecinos: cubren la semana, el mini calendario y sus flechas.
  const month = monthOf(date)
  const from = fromVenezuela(`${shiftMonthKey(month, -1)}-01`)
  const to = fromVenezuela(`${shiftMonthKey(month, 2)}-01`)

  const [rows, nextRows, googleConnection, totalAppointments] = await Promise.all([
    loadRows(profile.id, from, to),
    // Próximas: de cualquier mes. Desde 4 h antes (la cita más larga) para no perder la que está en curso.
    loadRows(profile.id, new Date(now.getTime() - 4 * 3_600_000), new Date(now.getTime() + 730 * 86_400_000), { take: 12, onlyOpen: true }),
    getGoogleConnection(profile.id),
    prisma.appointments.count({ where: { doctor_id: profile.id, status: { not: "cancelled" } } }),
  ])

  const appointments = rows.map(serialize)
  const upcoming = upcomingAppts(
    nextRows.map(serialize).filter((a) => endOf(a).getTime() > now.getTime()),
    now,
    4
  )

  return (
    <AgendaClient
      appointments={appointments}
      upcoming={upcoming}
      date={date}
      view={view}
      nowIso={now.toISOString()}
      doctorId={profile.id}
      hasAnyAppointment={totalAppointments > 0}
      googleConnection={googleConnection}
      loadedMonths={[shiftMonthKey(month, -1), month, shiftMonthKey(month, 1)]}
    />
  )
}
