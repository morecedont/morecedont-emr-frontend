import { redirect } from "next/navigation"
import Link from "next/link"
import { Prisma } from "@prisma/client"
import { requireActiveProfile } from "@/lib/session"
import { prisma } from "@/lib/prisma"
import { getDoctorClinics } from "@/lib/data/clinics"
import { patientIdsInClinic } from "@/lib/data/patient-clinic"
import { getGoogleConnection } from "@/lib/google/calendar"
import { readablePatientsWhere } from "@/lib/patient-access"
import { parseStatusFilter, patientStatus, patientStatusWhere, type PatientStatus } from "@/lib/patient-rules"
import { inProgressTitle, listSummary, medicalAlerts, patientAge } from "@/lib/patient-list-rules"
import { venezuelaDate, venezuelaParts } from "@/lib/venezuela-time"
import type { Appointment } from "@/types/appointments"
import PatientsList, { type PatientListRow } from "./components/PatientsList"

export const dynamic = "force-dynamic"

const PAGE_SIZE = 10

interface PatientsPageProps {
  searchParams: Promise<{
    page?: string
    clinic?: string
    search?: string
    status?: string
    view?: string
  }>
}

export default async function PatientsPage({ searchParams }: PatientsPageProps) {
  const profile = await requireActiveProfile()
  if (!profile) redirect("/login")

  const params = await searchParams
  const parsedPage = parseInt(params.page ?? "1", 10)
  const currentPage = Number.isFinite(parsedPage) ? Math.max(1, parsedPage) : 1
  const clinicFilter = params.clinic ?? ""
  const searchQuery = (params.search ?? "").trim()
  const statusFilter = parseStatusFilter(params.status)
  // "shared": pacientes de otros doctores que me dieron acceso (patient_access).
  const sharedView = params.view === "shared"

  const mineWhere = { current_doctor_id: profile.id } satisfies Prisma.patientsWhereInput
  const sharedWhere = {
    patient_access: { some: { doctor_id: profile.id } },
  } satisfies Prisma.patientsWhereInput
  // Los pacientes de la pestaña: siempre dentro de lo que este doctor puede leer.
  const tabWhere: Prisma.patientsWhereInput = {
    AND: [readablePatientsWhere(profile.id), sharedView ? sharedWhere : mineWhere],
  }

  const searchWhere: Prisma.patientsWhereInput = searchQuery
    ? {
        OR: [
          { full_name: { contains: searchQuery, mode: Prisma.QueryMode.insensitive } },
          { id_number: { contains: searchQuery, mode: Prisma.QueryMode.insensitive } },
          { email: { contains: searchQuery, mode: Prisma.QueryMode.insensitive } },
        ],
      }
    : {}

  // Clínica y estado se filtran en la consulta, antes de paginar, para que el filtro
  // busque en todos los pacientes y el total cuente solo los que pasan.
  // Las reglas están en src/lib/patient-rules.ts y src/lib/data/patient-clinic.ts.
  const now = new Date()
  const today = venezuelaDate(now)
  const clinicWhere: Prisma.patientsWhereInput[] = []
  if (clinicFilter) {
    const ids = await patientIdsInClinic(profile.id, clinicFilter, sharedView)
    clinicWhere.push({ id: { in: ids } })
  }
  // Lo que cuentan los botones de estado: la pestaña, la búsqueda y la clínica.
  const scope: Prisma.patientsWhereInput[] = [tabWhere, searchWhere, ...clinicWhere]
  const where: Prisma.patientsWhereInput = {
    AND: [...scope, ...(statusFilter ? [patientStatusWhere(statusFilter, now)] : [])],
  }
  const countStatus = (status: PatientStatus) =>
    prisma.patients.count({ where: { AND: [...scope, patientStatusWhere(status, now)] } })

  const [
    patientsRaw,
    totalCount,
    activeCount,
    firstVisitCount,
    inactiveCount,
    mineTotal,
    sharedTotal,
    pendingMine,
    doctorClinics,
    googleConnection,
    upcomingRows,
  ] = await Promise.all([
    prisma.patients.findMany({
      relationLoadStrategy: "join",
      where,
      include: {
        patient_access: { where: { doctor_id: profile.id }, select: { level: true } },
        current_doctor: { select: { full_name: true } },
        // La última historia (borradores incluidos): última visita y clínica.
        medical_histories: {
          orderBy: { created_at: "desc" },
          take: 1,
          include: { clinics: true },
        },
        // La próxima cita sin cancelar: su clínica (si no tiene historias) y la fecha del resumen.
        appointments: {
          where: { status: { not: "cancelled" }, scheduled_at: { gte: now } },
          orderBy: { scheduled_at: "asc" },
          take: 1,
          select: { scheduled_at: true, treatment_type: true, status: true, clinic: { select: { name: true } } },
        },
      },
      orderBy: { created_at: "desc" },
      skip: (currentPage - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.patients.count({ where }),
    countStatus("active"),
    countStatus("first_visit_pending"),
    countStatus("inactive"),
    prisma.patients.count({ where: mineWhere }),
    prisma.patients.count({ where: sharedWhere }),
    prisma.patients.count({ where: { ...mineWhere, ...patientStatusWhere("first_visit_pending", now) } }),
    getDoctorClinics(profile.id),
    getGoogleConnection(profile.id),
    // Las citas que siguen: el modal "Agendar cita" las usa para avisar cruces de horario.
    prisma.appointments.findMany({
      where: {
        doctor_id: profile.id,
        status: { in: ["scheduled", "confirmed"] },
        scheduled_at: { gte: new Date(now.getTime() - 4 * 3_600_000), lt: new Date(now.getTime() + 90 * 86_400_000) },
      },
      include: { patient: { select: { full_name: true, email: true } }, clinic: { select: { name: true } } },
      orderBy: { scheduled_at: "asc" },
      take: 300,
    }),
  ])

  // Historia confirmada más reciente de cada paciente de la página: su tratamiento en curso
  // y sus alertas médicas. Una sola consulta para toda la página.
  const activeHistories = patientsRaw.length
    ? await prisma.medical_histories.findMany({
        where: { patient_id: { in: patientsRaw.map((p) => p.id) }, status: "active" },
        orderBy: { created_at: "desc" },
        select: {
          patient_id: true,
          treatment_items: { orderBy: { item_number: "asc" }, take: 1, select: { description: true } },
          medical_backgrounds: { select: { immun_drug_allergy: true, blood_easy_bleeding: true } },
        },
      })
    : []
  const latestActive = new Map<string, (typeof activeHistories)[number]>()
  for (const h of activeHistories) if (!latestActive.has(h.patient_id)) latestActive.set(h.patient_id, h)

  // Objetos planos serializables para los Client Components.
  const patients: PatientListRow[] = patientsRaw.map((p) => {
    const lastHistory = p.medical_histories[0] ?? null
    const lastVisitDate = lastHistory?.created_at ?? null
    const next = p.appointments[0] ?? null
    const active = latestActive.get(p.id) ?? null
    const bg = active?.medical_backgrounds
    const nextParts = next && !sharedView && ["scheduled", "confirmed"].includes(next.status)
      ? venezuelaParts(next.scheduled_at)
      : null
    const level = p.patient_access[0]?.level
    return {
      id: p.id,
      fullName: p.full_name,
      email: p.email ?? null,
      phone: p.phone ?? null,
      idNumber: p.id_number ?? null,
      gender: p.gender ?? null,
      age: patientAge(p.date_of_birth ? p.date_of_birth.toISOString().slice(0, 10) : null, p.approximate_age, today),
      status: patientStatus(p.status, lastVisitDate, now),
      clinicName: lastHistory ? lastHistory.clinics?.name ?? null : next?.clinic.name ?? null,
      lastVisit: lastVisitDate ? venezuelaDate(lastVisitDate) : null,
      hasVisits: Boolean(lastHistory),
      inProgress: active ? inProgressTitle(active.treatment_items[0]?.description) : null,
      alerts: medicalAlerts(bg ? { drugAllergy: bg.immun_drug_allergy ?? false, easyBleeding: bg.blood_easy_bleeding ?? false } : null),
      nextAppointment: nextParts && next ? { date: nextParts.date, time: nextParts.time, reason: next.treatment_type } : null,
      shared: sharedView ? { by: p.current_doctor.full_name, level: level === "edit" ? "edit" : "view" } : null,
    }
  })

  const upcoming: Appointment[] = upcomingRows.map((a) => ({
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

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
      <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-primary">Consultorio</p>
          <h1 className="font-headline text-2xl font-extrabold text-on-surface sm:text-3xl">Pacientes</h1>
          <p className="mt-1 text-sm text-secondary">{listSummary(mineTotal, pendingMine)}</p>
        </div>
        <Link
          href="/patients/new"
          className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-gradient-to-br from-primary to-primary-container px-5 text-sm font-semibold text-on-primary shadow-md transition-all hover:brightness-110 active:scale-[0.98]"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-xl">add</span>
          Nuevo paciente
        </Link>
      </header>

      <PatientsList
        patients={patients}
        tab={sharedView ? "shared" : "mine"}
        mineTotal={mineTotal}
        sharedTotal={sharedTotal}
        query={searchQuery}
        clinics={doctorClinics}
        statusCounts={{
          "": activeCount + firstVisitCount + inactiveCount,
          active: activeCount,
          first_visit: firstVisitCount,
          inactive: inactiveCount,
        }}
        totalCount={totalCount}
        totalPages={totalPages}
        currentPage={currentPage}
        pageSize={PAGE_SIZE}
        todayIso={today}
        doctorId={profile.id}
        isGoogleConnected={googleConnection.status === "on"}
        upcomingAppointments={upcoming}
      />
    </div>
  )
}
