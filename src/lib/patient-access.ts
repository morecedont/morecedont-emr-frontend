import "server-only"
import { prisma } from "@/lib/prisma"
import { resolvePatientRole, type PatientRole } from "@/lib/patient-access-rules"

export * from "@/lib/patient-access-rules"

// Rol del doctor sobre un paciente (ver lib/patient-access-rules.ts), en una consulta.
// null también si el paciente no existe.
export async function getPatientRole(
  patientId: string,
  doctorId: string
): Promise<PatientRole> {
  const patient = await prisma.patients.findUnique({
    where: { id: patientId },
    select: {
      current_doctor_id: true,
      patient_access: { where: { doctor_id: doctorId }, select: { level: true } },
    },
  })
  if (!patient) return null
  return resolvePatientRole(patient.current_doctor_id, patient.patient_access[0]?.level, doctorId)
}

export interface HistoryAccess {
  patientId: string
  role: PatientRole
  /** La creó este doctor (puede leerla aunque ya no tenga acceso al paciente). */
  isCreator: boolean
  status: string
}

// Rol sobre el paciente de una historia, más si el doctor la creó. null si no existe.
export async function getHistoryAccess(
  historyId: string,
  doctorId: string
): Promise<HistoryAccess | null> {
  const history = await prisma.medical_histories.findUnique({
    where: { id: historyId },
    select: {
      patient_id: true,
      doctor_id: true,
      status: true,
      patients: {
        select: {
          current_doctor_id: true,
          patient_access: { where: { doctor_id: doctorId }, select: { level: true } },
        },
      },
    },
  })
  if (!history) return null
  return {
    patientId: history.patient_id,
    role: resolvePatientRole(
      history.patients.current_doctor_id,
      history.patients.patient_access[0]?.level,
      doctorId
    ),
    isCreator: history.doctor_id === doctorId,
    status: history.status,
  }
}

// Filtro de Prisma para "pacientes que este doctor puede leer" (dueño o con acceso).
export function readablePatientsWhere(doctorId: string) {
  return {
    OR: [
      { current_doctor_id: doctorId },
      { patient_access: { some: { doctor_id: doctorId } } },
    ],
  }
}

// Filtro para historias del paciente del que este doctor es el doctor actual.
// Para lo que no se comparte: costos del plan y pagos (ver canSeePrices).
export function ownedHistoryWhere(historyId: string, doctorId: string) {
  return { id: historyId, patients: { current_doctor_id: doctorId } }
}

// Filtro para historias que el doctor puede editar (dueño o acceso "edit").
export function editableHistoryWhere(historyId: string, doctorId: string) {
  return {
    id: historyId,
    patients: {
      OR: [
        { current_doctor_id: doctorId },
        { patient_access: { some: { doctor_id: doctorId, level: "edit" } } },
      ],
    },
  }
}
