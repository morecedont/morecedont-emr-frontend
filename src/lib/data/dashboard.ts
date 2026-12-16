import { unstable_cache } from "next/cache"
import { prisma } from "@/lib/prisma"
import { topClinicsByPatients } from "@/lib/data/patient-clinic"

export type DashboardClinicStat = { name: string; patient_count: number }
export type DashboardPatientStat = { patient_id: string; full_name: string; visit_count: number }

export type DashboardMetrics = {
  totalPatients: number
  topClinics: DashboardClinicStat[]
  topPatients: DashboardPatientStat[]
}

// Cached 60 s per doctor. Invalidate with revalidateTag(`dashboard-metrics-<doctorId>`)
// after patient creation or deletion.
export function getDashboardMetrics(doctorId: string): Promise<DashboardMetrics> {
  return unstable_cache(
    async () => {
      const [totalPatients, topClinics, topPatients] = await Promise.all([
        prisma.patients.count({ where: { current_doctor_id: doctorId } }),

        // Cada paciente cuenta en una sola clínica (src/lib/data/patient-clinic.ts).
        topClinicsByPatients(doctorId, 3),

        prisma.$queryRaw<DashboardPatientStat[]>`
          SELECT p.id AS patient_id, p.full_name, COUNT(mh.id)::int AS visit_count
          FROM patients p
          JOIN medical_histories mh ON mh.patient_id = p.id
          WHERE p.current_doctor_id = ${doctorId}::uuid
          GROUP BY p.id, p.full_name
          ORDER BY visit_count DESC
          LIMIT 3
        `,
      ])

      return { totalPatients, topClinics, topPatients }
    },
    [`dashboard-metrics-${doctorId}`],
    { revalidate: 60, tags: [`dashboard-metrics-${doctorId}`] }
  )()
}
