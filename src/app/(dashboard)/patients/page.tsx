import { redirect } from "next/navigation"
import Link from "next/link"
import { Prisma } from "@prisma/client"
import { requireActiveProfile } from "@/lib/session"
import { prisma } from "@/lib/prisma"
import { getDoctorClinics } from "@/lib/data/clinics"
import { patientIdsInClinic } from "@/lib/data/patient-clinic"
import { parseStatusFilter, patientStatus, patientStatusWhere } from "@/lib/patient-rules"
import PatientsTable, { type PatientRow } from "./components/PatientsTable"
import PatientsFilters from "./components/PatientsFilters"
import BottomStatsCards from "./components/BottomStatsCards"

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

export default async function PatientsPage({
  searchParams,
}: PatientsPageProps) {
  const profile = await requireActiveProfile()
  if (!profile) redirect("/login")

  const params = await searchParams
  const currentPage = Math.max(1, parseInt(params.page ?? "1", 10))
  const clinicFilter = params.clinic ?? ""
  const searchQuery = params.search ?? ""
  const statusFilter = parseStatusFilter(params.status)
  // "shared": pacientes de otros doctores que me dieron acceso (patient_access).
  const sharedView = params.view === "shared"

  // Build where clause
  const sharedWhere = {
    patient_access: { some: { doctor_id: profile.id } },
  } satisfies Prisma.patientsWhereInput
  const baseWhere: Prisma.patientsWhereInput = sharedView
    ? sharedWhere
    : { current_doctor_id: profile.id }

  const searchWhere: Prisma.patientsWhereInput = searchQuery
    ? {
        OR: [
          { full_name: { contains: searchQuery, mode: Prisma.QueryMode.insensitive } },
          { id_number: { contains: searchQuery, mode: Prisma.QueryMode.insensitive } },
          { email: { contains: searchQuery, mode: Prisma.QueryMode.insensitive } },
        ],
      }
    : {}

  // Estado y clínica se filtran en la consulta, antes de paginar, para que el
  // filtro busque en todos los pacientes y el total cuente solo los que pasan.
  // Las reglas están en src/lib/patient-rules.ts y src/lib/data/patient-clinic.ts.
  const now = new Date()
  const filters: Prisma.patientsWhereInput[] = []
  if (statusFilter) filters.push(patientStatusWhere(statusFilter, now))
  if (clinicFilter) {
    const ids = await patientIdsInClinic(profile.id, clinicFilter, sharedView)
    filters.push({ id: { in: ids } })
  }

  const where: Prisma.patientsWhereInput = { AND: [baseWhere, searchWhere, ...filters] }

  const [patientsRaw, totalCount, doctorClinics, sharedCount] = await Promise.all([
    prisma.patients.findMany({
      relationLoadStrategy: "join",
      where,
      include: {
        patient_access: { where: { doctor_id: profile.id }, select: { level: true } },
        medical_histories: {
          orderBy: { created_at: "desc" },
          take: 1,
          include: {
            clinics: true,
            treatment_items: {
              orderBy: { item_number: "asc" },
              take: 1,
            },
          },
        },
        // Para la clínica de quien todavía no tiene historias: la de su próxima cita.
        appointments: {
          where: { status: { not: "cancelled" }, scheduled_at: { gte: now } },
          orderBy: { scheduled_at: "asc" },
          take: 1,
          select: { clinic: { select: { name: true } } },
        },
      },
      orderBy: { created_at: "desc" },
      skip: (currentPage - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.patients.count({ where }),
    getDoctorClinics(profile.id),
    prisma.patients.count({ where: sharedWhere }),
  ])

  // Map to plain serializable objects
  const patients: PatientRow[] = patientsRaw.map((p) => {
    const lastHistory = p.medical_histories[0] ?? null
    const lastVisitDate = lastHistory?.created_at ?? null
    const clinicName = lastHistory
      ? lastHistory.clinics?.name ?? null
      : p.appointments[0]?.clinic.name ?? null

    return {
      id: p.id,
      fullName: p.full_name,
      email: p.email ?? null,
      phone: p.phone ?? null,
      idNumber: p.id_number ?? null,
      lastVisitDate: lastVisitDate ? lastVisitDate.toISOString() : null,
      clinicName,
      status: patientStatus(p.status, lastVisitDate, now),
      sharedLevel: sharedView
        ? p.patient_access[0]?.level === "edit"
          ? "edit"
          : "view"
        : null,
    }
  })

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-on-surface">
            Pacientes
          </h1>
          <p className="text-sm text-secondary mt-0.5">
            {totalCount} paciente{totalCount !== 1 ? "s" : ""} registrado
            {totalCount !== 1 ? "s" : ""}
          </p>
        </div>
      </div>

      {(sharedCount > 0 || sharedView) && (
        <nav aria-label="Qué pacientes ver" className="flex gap-2 mb-4 overflow-x-auto">
          {[
            { href: "/patients", label: "Mis pacientes", active: !sharedView },
            { href: "/patients?view=shared", label: `Compartidos conmigo (${sharedCount})`, active: sharedView },
          ].map((tab) => (
            <Link
              key={tab.href}
              href={tab.href}
              aria-current={tab.active ? "page" : undefined}
              className={`h-11 px-4 inline-flex items-center rounded-lg text-sm font-semibold whitespace-nowrap transition-colors ${
                tab.active
                  ? "bg-sidebar-active text-white"
                  : "bg-surface-container-lowest text-secondary hover:bg-surface-container"
              }`}
            >
              {tab.label}
            </Link>
          ))}
        </nav>
      )}

      {/* Filters */}
      <div className="mb-5">
        <PatientsFilters clinics={doctorClinics} />
      </div>

      {/* Table */}
      <PatientsTable
        patients={patients}
        totalCount={totalCount}
        totalPages={totalPages}
        currentPage={currentPage}
        hasFilters={Boolean(searchQuery || clinicFilter || statusFilter)}
        isSharedView={sharedView}
      />

      {/* Bottom stats cards */}
      <BottomStatsCards doctorId={profile.id} />
    </div>
  )
}
