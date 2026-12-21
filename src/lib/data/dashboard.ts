import { unstable_cache } from "next/cache"
import { prisma } from "@/lib/prisma"
import { patientStatusWhere } from "@/lib/patient-rules"
import { topClinicsByPatients, type ClinicPatientCount } from "@/lib/data/patient-clinic"

export type DashboardPatientStat = {
  patient_id: string
  full_name: string
  visit_count: number
  /** Fecha de la última visita (ISO, UTC). */
  last_visit: string
  /** Primer tratamiento del plan de su última historia; null si no tiene. */
  procedure: string | null
}

/** Pacientes por estado. Los tres suman el total (reglas en src/lib/patient-rules.ts). */
export type DashboardStatusCounts = { active: number; firstVisit: number; inactive: number }

/** Pacientes por clínica. Cada paciente cuenta en una sola, así que todo suma el total. */
export type DashboardClinicMix = { clinics: ClinicPatientCount[]; noClinic: number }

export type DashboardMetrics = {
  totalPatients: number
  statusCounts: DashboardStatusCounts
  clinicMix: DashboardClinicMix
  topPatients: DashboardPatientStat[]
}

// Cached 60 s per doctor. Invalidate with revalidateTag(`dashboard-metrics-<doctorId>`)
// after patient creation or deletion.
export function getDashboardMetrics(doctorId: string): Promise<DashboardMetrics> {
  return unstable_cache(
    async () => {
      const mine = { current_doctor_id: doctorId }
      const [totalPatients, active, firstVisit, inactive, clinics, topPatients] = await Promise.all([
        prisma.patients.count({ where: mine }),
        prisma.patients.count({ where: { ...mine, ...patientStatusWhere("active") } }),
        prisma.patients.count({ where: { ...mine, ...patientStatusWhere("first_visit_pending") } }),
        prisma.patients.count({ where: { ...mine, ...patientStatusWhere("inactive") } }),

        // Cada paciente cuenta en una sola clínica (src/lib/data/patient-clinic.ts).
        topClinicsByPatients(doctorId, 1000),

        // Los que más te visitan: cuántas historias, la fecha de la última y su primer tratamiento.
        // La fecha va como texto ISO: lo que sale de unstable_cache es JSON.
        prisma.$queryRaw<DashboardPatientStat[]>`
          SELECT p.id AS patient_id, p.full_name, COUNT(mh.id)::int AS visit_count,
            to_char(MAX(mh.created_at) AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS last_visit,
            (
              SELECT ti.description
              FROM medical_histories h2
              JOIN treatment_items ti ON ti.medical_history_id = h2.id
              WHERE h2.patient_id = p.id
              ORDER BY h2.created_at DESC, ti.item_number ASC
              LIMIT 1
            ) AS procedure
          FROM patients p
          JOIN medical_histories mh ON mh.patient_id = p.id
          WHERE p.current_doctor_id = ${doctorId}::uuid
          GROUP BY p.id, p.full_name
          ORDER BY visit_count DESC, MAX(mh.created_at) DESC, p.full_name ASC
          LIMIT 3
        `,
      ])

      const withClinic = clinics.reduce((sum, c) => sum + c.patient_count, 0)

      return {
        totalPatients,
        statusCounts: { active, firstVisit, inactive },
        clinicMix: { clinics, noClinic: Math.max(0, totalPatients - withClinic) },
        topPatients,
      }
    },
    [`dashboard-metrics-${doctorId}`],
    { revalidate: 60, tags: [`dashboard-metrics-${doctorId}`] }
  )()
}
