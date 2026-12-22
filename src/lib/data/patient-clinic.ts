import "server-only"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"

// Clínica de un paciente: la de su última historia. Si todavía no tiene
// historias, la de su próxima cita (sin contar las canceladas). Cada paciente
// cuenta en una sola clínica, así que los conteos por clínica suman el total.
// Espera la tabla patients con el alias `p`.
const PATIENT_CLINIC_ID = Prisma.sql`(
  CASE WHEN EXISTS (SELECT 1 FROM medical_histories h WHERE h.patient_id = p.id)
    THEN (
      SELECT h.clinic_id FROM medical_histories h
      WHERE h.patient_id = p.id
      ORDER BY h.created_at DESC
      LIMIT 1
    )
    ELSE (
      SELECT a.clinic_id FROM appointments a
      WHERE a.patient_id = p.id
        AND a.status <> 'cancelled'
        AND a.scheduled_at >= now()
      ORDER BY a.scheduled_at ASC
      LIMIT 1
    )
  END
)`

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Ids de los pacientes que ve el doctor (los suyos, o los compartidos con él)
 * cuya clínica es `clinicId`. Para filtrar en la consulta, antes de paginar.
 */
export async function patientIdsInClinic(
  doctorId: string,
  clinicId: string,
  shared: boolean,
): Promise<string[]> {
  if (!UUID.test(clinicId)) return []
  const scope = shared
    ? Prisma.sql`EXISTS (SELECT 1 FROM patient_access pa WHERE pa.patient_id = p.id AND pa.doctor_id = ${doctorId}::uuid)`
    : Prisma.sql`p.current_doctor_id = ${doctorId}::uuid`
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    SELECT p.id FROM patients p
    WHERE ${scope} AND ${PATIENT_CLINIC_ID} = ${clinicId}::uuid
  `
  return rows.map((r) => r.id)
}

export type ClinicPatientCount = { id: string; name: string; patient_count: number }

/** Las clínicas con más pacientes del doctor, contando cada paciente una vez. */
export function topClinicsByPatients(doctorId: string, limit: number) {
  return prisma.$queryRaw<ClinicPatientCount[]>`
    SELECT c.id::text AS id, c.name, COUNT(*)::int AS patient_count
    FROM (
      SELECT ${PATIENT_CLINIC_ID} AS clinic_id
      FROM patients p
      WHERE p.current_doctor_id = ${doctorId}::uuid
    ) pc
    JOIN clinics c ON c.id = pc.clinic_id
    GROUP BY c.id, c.name
    ORDER BY patient_count DESC, c.name ASC
    LIMIT ${limit}
  `
}
