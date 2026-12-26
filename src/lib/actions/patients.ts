"use server"

import { requireActiveProfile } from "@/lib/session"
import { prisma } from "@/lib/prisma"
import { Prisma, type pain_relief } from "@prisma/client"
import { revalidatePath, revalidateTag } from "next/cache"
import { deleteStorageFile } from "@/lib/storage"
import { syncTransferredAppointments } from "@/lib/google/transfer-sync"
import { editableHistoryWhere } from "@/lib/patient-access"
import { assignItemNumbers, MAX_ITEM_NUMBER } from "@/lib/treatment-plan-rules"
import { normalizeGender } from "@/lib/constants/patient"
import { resolvePatientEmail } from "@/lib/patient-email"
import { isOwnClinic, ownClinicFor } from "@/lib/clinic-access"
import { pickMedicalBackground, type MedicalBackgroundData } from "@/lib/medical-background-fields"
import { parseInput } from "@/lib/schemas/common"
import {
  HISTORY_LABELS,
  backgroundTextsSchema,
  canalsSchema,
  dentalExamSchema,
  endoSessionsSchema,
  endodonticSchema,
  toothRecordsSchema,
  treatmentItemsSchema,
  treatmentPaymentsSchema,
} from "@/lib/schemas/history"
import {
  PATIENT_LABELS,
  emergencyDataSchema,
  patientUpdateSchema,
  personalDataSchema,
  transferNotesSchema,
} from "@/lib/schemas/patients"

// ─── Doctor search (used by TransferPatientModal) ────────────────────────────

export async function searchDoctors(query: string) {
  const profile = await requireActiveProfile()
  if (!profile) return []

  const doctors = await prisma.profiles.findMany({
    where: {
      role: "doctor",
      status: "active",
      id: { not: profile.id },
      OR: [
        { full_name: { contains: query, mode: Prisma.QueryMode.insensitive } },
        { email: { contains: query, mode: Prisma.QueryMode.insensitive } },
      ],
    },
    select: { id: true, full_name: true, email: true, specialty: true },
    take: 10,
  })

  return doctors
}

// ─── Transfer patient to another doctor ──────────────────────────────────────

// Citas que pasan al doctor nuevo con el traspaso: las futuras que siguen en pie.
// Las pasadas, las canceladas y las cerradas quedan con quien las atendió.
function movableAppointmentsWhere(patientId: string, doctorId: string) {
  return {
    patient_id: patientId,
    doctor_id: doctorId,
    scheduled_at: { gte: new Date() },
    status: { in: ["scheduled", "confirmed"] as ("scheduled" | "confirmed")[] },
  }
}

// Para el modal: cuántas citas futuras pasan al doctor nuevo.
export async function getTransferPreview(
  patientId: string
): Promise<{ futureAppointments?: number; error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }

  const patient = await prisma.patients.findUnique({
    where: { id: patientId },
    select: { current_doctor_id: true },
  })
  if (!patient || patient.current_doctor_id !== profile.id) {
    return { error: "No autorizado" }
  }

  const futureAppointments = await prisma.appointments.count({
    where: movableAppointmentsWhere(patientId, profile.id),
  })
  return { futureAppointments }
}

export async function transferPatient(
  patientId: string,
  targetDoctorId: string,
  notes?: string
): Promise<{ success: boolean; movedAppointments?: number; error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile) return { success: false, error: "No autorizado" }
  const parsedNotes = parseInput(transferNotesSchema, notes, { notes: "Notas" })
  if ("error" in parsedNotes) return { success: false, error: parsedNotes.error }

  const patient = await prisma.patients.findUnique({
    where: { id: patientId },
    select: { current_doctor_id: true },
  })
  if (!patient || patient.current_doctor_id !== profile.id) {
    return { success: false, error: "No autorizado" }
  }

  const target = await prisma.profiles.findUnique({
    where: { id: targetDoctorId },
    select: { status: true, role: true },
  })
  if (!target || target.status !== "active" || target.role !== "doctor") {
    return { success: false, error: "Doctor no encontrado o no activo" }
  }

  // Paciente, registro del traspaso y citas futuras cambian juntos. El evento de
  // Google de cada cita se limpia acá y se rehace después, fuera de la transacción.
  const moved = await prisma.$transaction(async (tx) => {
    const updated = await tx.patients.updateMany({
      where: { id: patientId, current_doctor_id: profile.id },
      data: { current_doctor_id: targetDoctorId },
    })
    if (updated.count === 0) return null

    // Los accesos compartidos eran del doctor anterior: el nuevo decide a quién darlos.
    await tx.patient_access.deleteMany({ where: { patient_id: patientId } })

    await tx.patient_transfers.create({
      data: {
        patient_id: patientId,
        from_doctor_id: profile.id,
        to_doctor_id: targetDoctorId,
        notes: notes ?? null,
      },
    })

    const appointments = await tx.appointments.findMany({
      where: movableAppointmentsWhere(patientId, profile.id),
      select: { id: true, gcal_event_id: true, clinic_id: true },
    })
    // Las clínicas son de cada doctor: cada cita pasa con la clínica del doctor nuevo
    // que corresponde al mismo lugar (la suya con ese nombre, o una copia).
    const byClinic = new Map<string, string[]>()
    for (const a of appointments) byClinic.set(a.clinic_id, [...(byClinic.get(a.clinic_id) ?? []), a.id])
    for (const [clinicId, ids] of byClinic) {
      await tx.appointments.updateMany({
        where: { id: { in: ids } },
        data: {
          doctor_id: targetDoctorId,
          clinic_id: await ownClinicFor(tx, clinicId, targetDoctorId),
          gcal_event_id: null,
          gcal_sync_status: "pending",
          updated_at: new Date(),
        },
      })
    }
    return appointments.map((a) => ({ id: a.id, previousEventId: a.gcal_event_id }))
  })
  if (!moved) return { success: false, error: "No autorizado" }

  await syncTransferredAppointments(profile.id, targetDoctorId, moved)

  revalidatePath("/patients")
  revalidatePath("/agenda")
  revalidateTag(`dashboard-metrics-${profile.id}`, "max")
  revalidateTag(`dashboard-metrics-${targetDoctorId}`, "max")
  revalidateTag("doctor-clinics", "max") // el doctor nuevo puede recibir una copia de la clínica
  return { success: true, movedAppointments: moved.length }
}

// ─── Medical history actions ─────────────────────────────────────────────────

// Un borrador vacío: sin ninguna sección guardada ni archivos. Se reusa al
// empezar una historia y es lo único que la limpieza de borradores borra.
const emptyDraftWhere = {
  status: "draft",
  medical_backgrounds: null,
  dental_exams: null,
  endodontics: { none: {} },
  treatment_items: { none: {} },
  treatment_payments: { none: {} },
  attachments: { none: {} },
} satisfies Prisma.medical_historiesWhereInput

// Empieza una historia nueva del paciente. Si el doctor ya tiene un borrador
// vacío de ese paciente, lo reusa: volver atrás o recargar no deja borradores
// de más. La llama el navegador desde `history/new`, nunca el render de una página.
export async function startMedicalHistory(
  patientId: string
): Promise<{ medicalHistoryId?: string; error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }

  const patient = await prisma.patients.findUnique({
    where: { id: patientId },
    select: { current_doctor_id: true },
  })
  if (!patient || patient.current_doctor_id !== profile.id) {
    return { error: "No autorizado" }
  }

  try {
    const emptyDraft = await prisma.medical_histories.findFirst({
      where: { ...emptyDraftWhere, patient_id: patientId, doctor_id: profile.id },
      orderBy: { created_at: "desc" },
      select: { id: true },
    })
    if (emptyDraft) return { medicalHistoryId: emptyDraft.id }

    const latest = await prisma.medical_histories.findFirst({
      where: { patient_id: patientId },
      orderBy: { created_at: "desc" },
      select: { currency: true },
    })
    // La clínica sale de la última historia de este doctor, nunca de la de otro
    // (por ejemplo, antes de un traspaso): las clínicas son de cada doctor.
    const latestOwn = await prisma.medical_histories.findFirst({
      where: { patient_id: patientId, doctor_id: profile.id, clinic_id: { not: null } },
      orderBy: { created_at: "desc" },
      select: { clinic_id: true },
    })
    const clinicId = (await isOwnClinic(profile.id, latestOwn?.clinic_id)) ? latestOwn!.clinic_id : null
    const history = await prisma.medical_histories.create({
      data: {
        patient_id: patientId,
        doctor_id: profile.id,
        clinic_id: clinicId,
        currency: latest?.currency ?? "USD",
        status: "draft",
      },
      select: { id: true },
    })
    revalidatePath(`/patients/${patientId}`)
    return { medicalHistoryId: history.id }
  } catch (err) {
    console.error("startMedicalHistory error:", err)
    return { error: "No se pudo crear la historia clínica. Intenta de nuevo." }
  }
}

// ─── Update clinic on latest medical history ─────────────────────────────────

export async function updateLatestHistoryClinic(
  patientId: string,
  clinicId: string | null
): Promise<{ success: boolean; error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile) return { success: false, error: "No autorizado" }

  const patient = await prisma.patients.findUnique({
    where: { id: patientId },
    select: { current_doctor_id: true },
  })
  if (!patient || patient.current_doctor_id !== profile.id) {
    return { success: false, error: "No autorizado" }
  }

  // Solo una clínica propia, y solo en una historia propia: la historia de otro
  // doctor (antes de un traspaso) conserva la clínica con la que se creó.
  if (clinicId !== null && !(await isOwnClinic(profile.id, clinicId))) {
    return { success: false, error: "No autorizado" }
  }

  const latestHistory = await prisma.medical_histories.findFirst({
    where: { patient_id: patientId, doctor_id: profile.id },
    orderBy: { created_at: "desc" },
    select: { id: true },
  })
  if (!latestHistory) {
    return { success: false, error: "Todavía no tienes una historia de este paciente. La clínica se elige al crearla." }
  }

  await prisma.medical_histories.update({
    where: { id: latestHistory.id },
    data: { clinic_id: clinicId },
  })

  revalidatePath(`/patients/${patientId}`)
  return { success: true }
}

// ─── New patient wizard actions ───────────────────────────────────────────────

export async function checkDuplicatePatient(
  idNumber: string,
  dateOfBirth: string
): Promise<boolean> {
  const profile = await requireActiveProfile()
  if (!profile) return false

  // Solo busca entre los pacientes del doctor que consulta: no revela
  // la existencia de pacientes de otros doctores.
  const existing = await prisma.patients.findFirst({
    where: {
      id_number: idNumber,
      date_of_birth: new Date(dateOfBirth),
      current_doctor_id: profile.id,
    },
    select: { id: true },
  })
  return !!existing
}

export type PersonalData = {
  fullName: string
  idNumber: string
  dateOfBirth: string
  gender: string
  bloodType: string
  occupation: string
  phone: string
  email: string
  /** "No tiene correo": se guarda sin correo y la cita no le avisa al paciente. */
  noEmail: boolean
  address: string
}

export type EmergencyData = {
  emergencyContact: string
  emergencyPhone: string
  lastDentalVisit: string
  clinicId: string
  currency: string
}

export async function createPatient(
  personalInput: PersonalData,
  emergencyInput: EmergencyData,
  doctorId: string
): Promise<{ patientId?: string; medicalHistoryId?: string; error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile || profile.id !== doctorId) return { error: "No autorizado" }

  // Una action se puede llamar con un POST armado a mano: se valida todo antes de guardar.
  const parsedPersonal = parseInput(personalDataSchema, personalInput, PATIENT_LABELS)
  if ("error" in parsedPersonal) return { error: parsedPersonal.error }
  const parsedEmergency = parseInput(emergencyDataSchema, emergencyInput, PATIENT_LABELS)
  if ("error" in parsedEmergency) return { error: parsedEmergency.error }
  const personalData = parsedPersonal.data
  const emergencyData = parsedEmergency.data

  const mail = resolvePatientEmail(personalData.email, personalData.noEmail)
  if ("error" in mail) return { error: mail.error }

  // La clínica tiene que ser una de las que registró el doctor.
  if (emergencyData.clinicId && !(await isOwnClinic(doctorId, emergencyData.clinicId))) {
    return { error: "No autorizado" }
  }

  try {
    const patient = await prisma.patients.create({
      data: {
        full_name: personalData.fullName,
        id_number: personalData.idNumber || null,
        date_of_birth: personalData.dateOfBirth ? new Date(personalData.dateOfBirth) : null,
        gender: normalizeGender(personalData.gender) || null,
        blood_type: personalData.bloodType || null,
        phone: personalData.phone || null,
        email: mail.email,
        address: personalData.address || null,
        occupation: personalData.occupation || null,
        created_by: doctorId,
        current_doctor_id: doctorId,
      },
    })

    const medicalHistory = await prisma.medical_histories.create({
      data: {
        patient_id: patient.id,
        doctor_id: doctorId,
        clinic_id: emergencyData.clinicId || null,
        currency: emergencyData.currency ?? "USD",
        last_dental_visit: emergencyData.lastDentalVisit ? new Date(emergencyData.lastDentalVisit) : null,
        emergency_contact: emergencyData.emergencyContact
          ? `${emergencyData.emergencyContact} | ${emergencyData.emergencyPhone}`
          : null,
        status: "active",
      },
    })

    revalidatePath("/patients")
    revalidateTag(`dashboard-metrics-${doctorId}`, "max")
    return { patientId: patient.id, medicalHistoryId: medicalHistory.id }
  } catch (err) {
    console.error("createPatient error:", err)
    return { error: "Error al crear el paciente" }
  }
}

// Puede editar la historia: doctor actual del paciente o acceso compartido "edit".
async function verifyPatientAccess(medicalHistoryId: string, doctorId: string): Promise<boolean> {
  const history = await prisma.medical_histories.findFirst({
    where: editableHistoryWhere(medicalHistoryId, doctorId),
    select: { id: true },
  })
  return !!history
}

// Los campos y el tipo viven en lib/medical-background-fields.ts (puro, con prueba).
export type { MedicalBackgroundData }

export async function saveMedicalBackground(
  medicalHistoryId: string,
  data: MedicalBackgroundData
): Promise<{ error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }
  if (!(await verifyPatientAccess(medicalHistoryId, profile.id))) return { error: "No autorizado" }

  // Solo los campos conocidos: una clave de más (medical_history_id, id) movería
  // los antecedentes a otra historia. El id de la historia lo pone el servidor, al final.
  const fields = pickMedicalBackground(data)
  const texts = parseInput(backgroundTextsSchema, fields, HISTORY_LABELS)
  if ("error" in texts) return { error: texts.error }

  try {
    await prisma.medical_backgrounds.upsert({
      where: { medical_history_id: medicalHistoryId },
      update: fields,
      create: { ...fields, medical_history_id: medicalHistoryId },
    })
    return {}
  } catch (err) {
    console.error("saveMedicalBackground error:", err)
    return { error: "Error al guardar antecedentes" }
  }
}

export type DentalExamData = {
  problem_atm: boolean
  problem_crowding: boolean
  problem_periodontitis: boolean
  problem_gingivitis: boolean
  problem_habits: boolean
  problem_takes_aspirin: boolean
  problem_wisdom_extract: boolean
  problem_other: string
  eruption_status: "erupted" | "semi" | "not_erupted" | null
  specifications: string
  observations: string
  definitive_diagnosis: string
  treatment_plan_notes: string
}

export type ToothRecord = {
  toothNumber: number
  vestibularStatus: string
  lingualStatus: string
}

export async function saveDentalExam(
  medicalHistoryId: string,
  examInput: DentalExamData,
  toothInput: ToothRecord[]
): Promise<{ error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }
  if (!(await verifyPatientAccess(medicalHistoryId, profile.id))) return { error: "No autorizado" }

  // Una action se puede llamar con un POST armado a mano: se valida todo antes de guardar.
  const parsedExam = parseInput(dentalExamSchema, examInput, HISTORY_LABELS)
  if ("error" in parsedExam) return { error: parsedExam.error }
  const parsedTeeth = parseInput(toothRecordsSchema, toothInput, HISTORY_LABELS)
  if ("error" in parsedTeeth) return { error: parsedTeeth.error }
  const examData = parsedExam.data
  const toothRecords = parsedTeeth.data

  try {
    const exam = await prisma.dental_exams.upsert({
      where: { medical_history_id: medicalHistoryId },
      update: {
        problem_atm: examData.problem_atm,
        problem_crowding: examData.problem_crowding,
        problem_periodontitis: examData.problem_periodontitis,
        problem_gingivitis: examData.problem_gingivitis,
        problem_habits: examData.problem_habits,
        problem_takes_aspirin: examData.problem_takes_aspirin,
        problem_wisdom_extract: examData.problem_wisdom_extract,
        problem_other: examData.problem_other || null,
        eruption_status: examData.eruption_status,
        specifications: examData.specifications || null,
        observations: examData.observations || null,
        definitive_diagnosis: examData.definitive_diagnosis || null,
        treatment_plan_notes: examData.treatment_plan_notes || null,
      },
      create: {
        medical_history_id: medicalHistoryId,
        problem_atm: examData.problem_atm,
        problem_crowding: examData.problem_crowding,
        problem_periodontitis: examData.problem_periodontitis,
        problem_gingivitis: examData.problem_gingivitis,
        problem_habits: examData.problem_habits,
        problem_takes_aspirin: examData.problem_takes_aspirin,
        problem_wisdom_extract: examData.problem_wisdom_extract,
        problem_other: examData.problem_other || null,
        eruption_status: examData.eruption_status,
        specifications: examData.specifications || null,
        observations: examData.observations || null,
        definitive_diagnosis: examData.definitive_diagnosis || null,
        treatment_plan_notes: examData.treatment_plan_notes || null,
      },
    })

    // Replace tooth records atomically: deleteMany + createMany vs N individual upserts
    if (toothRecords.length > 0) {
      await prisma.$transaction([
        prisma.tooth_records.deleteMany({ where: { dental_exam_id: exam.id } }),
        prisma.tooth_records.createMany({
          data: toothRecords.map((tr) => ({
            dental_exam_id: exam.id,
            tooth_number: tr.toothNumber,
            vestibular_status: tr.vestibularStatus,
            lingual_status: tr.lingualStatus,
          })),
        }),
      ])
    } else {
      await prisma.tooth_records.deleteMany({ where: { dental_exam_id: exam.id } })
    }

    return {}
  } catch (err) {
    console.error("saveDentalExam error:", err)
    return { error: "Error al guardar examen dental" }
  }
}

export type EndodonticData = {
  toothNumber: number
  painType: string | null
  painIntensity: number | null
  painQuality: string | null
  painRelief: string[]
  percussionVertical: string | null
  percussionHorizontal: string | null
  palpationApical: string | null
  palpationGum: string | null
  mobilityGrade: string | null
  thermalTests: string
  pulpChamber: string | null
  canals: string | null
  periapicalZone: string | null
  pulpDiagnosis: string
  periapicalDiagnosis: string
  canalName: string
  canalReference: string
  canalLength: string
  irrigationProtocols: string[]
  instrumentation: string[]
  obturation: string | null
  sealerCement: string | null
  file_initial: string | null
  file_final: string | null
  file_length: number | null
  file_notes: string | null
}

export type EndoSession = {
  date: string
  activities: string[]
  notes: string
}

export type CanalEntry = {
  canal_code: string
  canal_label: string
  reference: string
  length_mm: number | null
  notes: string
}

const PAIN_RELIEF_VALUES: readonly pain_relief[] = ["cold", "heat", "sweet", "analgesics"]

// Solo los valores del enum y sin repetir: lo que llegue de más se descarta.
function cleanPainRelief(values: unknown): pain_relief[] {
  if (!Array.isArray(values)) return []
  return PAIN_RELIEF_VALUES.filter((v) => values.includes(v))
}

export async function saveEndodontics(
  medicalHistoryId: string,
  dataInput: EndodonticData,
  sessionsInput: EndoSession[],
  canalsInput: CanalEntry[] = []
): Promise<{ error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }
  if (!(await verifyPatientAccess(medicalHistoryId, profile.id))) return { error: "No autorizado" }

  // Una action se puede llamar con un POST armado a mano: se valida todo antes de guardar.
  const parsedData = parseInput(endodonticSchema, dataInput, HISTORY_LABELS)
  if ("error" in parsedData) return { error: parsedData.error }
  const parsedSessions = parseInput(endoSessionsSchema, sessionsInput, HISTORY_LABELS)
  if ("error" in parsedSessions) return { error: parsedSessions.error }
  const parsedCanals = parseInput(canalsSchema, canalsInput ?? [], HISTORY_LABELS)
  if ("error" in parsedCanals) return { error: parsedCanals.error }
  const data = parsedData.data
  const sessions = parsedSessions.data
  const canals = parsedCanals.data

  try {
    // Find existing endo for this tooth in this history
    const existing = await prisma.endodontics.findFirst({
      where: { medical_history_id: medicalHistoryId, tooth_number: data.toothNumber },
    })

    let endoId: string
    const payload = {
      tooth_number: data.toothNumber,
      pain_type: data.painType,
      pain_intensity: data.painIntensity,
      pain_quality: data.painQuality,
      pain_relief: cleanPainRelief(data.painRelief),
      percussion_vertical: data.percussionVertical,
      percussion_horizontal: data.percussionHorizontal,
      palpation_apical: data.palpationApical,
      palpation_gum: data.palpationGum,
      mobility_grade: data.mobilityGrade,
      thermal_tests: data.thermalTests || null,
      pulp_chamber: data.pulpChamber,
      canals: data.canals,
      periapical_zone: data.periapicalZone,
      pulp_diagnosis: data.pulpDiagnosis || null,
      periapical_diagnosis: data.periapicalDiagnosis || null,
      canal_name: data.canalName || null,
      canal_reference: data.canalReference || null,
      canal_length: data.canalLength || null,
      irrigation_protocols: data.irrigationProtocols,
      instrumentation: data.instrumentation,
      obturation: data.obturation,
      sealer_cement: data.sealerCement || null,
      file_initial: data.file_initial ?? null,
      file_final: data.file_final ?? null,
      file_length: data.file_length ?? null,
      file_notes: data.file_notes ?? null,
    }

    if (existing) {
      await prisma.endodontics.update({ where: { id: existing.id }, data: payload })
      // Delete old sessions before re-inserting
      await prisma.endodontic_sessions.deleteMany({ where: { endodontic_id: existing.id } })
      endoId = existing.id
    } else {
      const endo = await prisma.endodontics.create({
        data: { medical_history_id: medicalHistoryId, ...payload },
      })
      endoId = endo.id
    }

    // Replace canals
    await prisma.endodontic_canals.deleteMany({ where: { endodontic_id: endoId } })
    if (canals.length > 0) {
      await prisma.endodontic_canals.createMany({
        data: canals.map((c) => ({
          endodontic_id: endoId,
          canal_code: c.canal_code,
          canal_label: c.canal_label,
          reference: c.reference || null,
          length_mm: c.length_mm,
          notes: c.notes || null,
        })),
      })
    }

    // Insert sessions with a single createMany instead of N individual creates
    const validSessions = sessions.filter((s) => s.date && s.activities.length > 0)
    if (validSessions.length > 0) {
      await prisma.endodontic_sessions.createMany({
        data: validSessions.map((s) => ({
          endodontic_id: endoId,
          session_date: new Date(s.date),
          activities: s.activities,
          notes: s.notes || null,
        })),
      })
    }

    return {}
  } catch (err) {
    console.error("saveEndodontics error:", err)
    return { error: "Error al guardar endodoncia" }
  }
}

export type TreatmentItem = {
  itemNumber: number
  description: string
  cost: number
}

export type TreatmentPayment = {
  date: string
  toothUnit: string
  clinicalActivity: string
  cost: number
  payment: number
}

export type PatientUpdateData = {
  fullName: string
  idNumber: string
  dateOfBirth: string
  gender: string
  bloodType: string
  occupation: string
  phone: string
  email: string
  /** "No tiene correo": se guarda sin correo y la cita no le avisa al paciente. */
  noEmail: boolean
  address: string
}

export async function updatePatient(
  patientId: string,
  input: PatientUpdateData
): Promise<{ error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }

  const patient = await prisma.patients.findUnique({
    where: { id: patientId },
    select: { current_doctor_id: true },
  })
  if (!patient || patient.current_doctor_id !== profile.id) {
    return { error: "No autorizado" }
  }

  // Una action se puede llamar con un POST armado a mano: se valida todo antes de guardar.
  const parsed = parseInput(patientUpdateSchema, input, PATIENT_LABELS)
  if ("error" in parsed) return { error: parsed.error }
  const data = parsed.data

  const mail = resolvePatientEmail(data.email, data.noEmail)
  if ("error" in mail) return { error: mail.error }

  try {
    await prisma.patients.update({
      where: { id: patientId },
      data: {
        full_name: data.fullName,
        id_number: data.idNumber || null,
        date_of_birth: data.dateOfBirth ? new Date(data.dateOfBirth) : null,
        gender: normalizeGender(data.gender) || null,
        blood_type: data.bloodType || null,
        phone: data.phone || null,
        email: mail.email,
        address: data.address || null,
        occupation: data.occupation || null,
      },
    })
    return {}
  } catch (err) {
    console.error("updatePatient error:", err)
    return { error: "Error al actualizar el paciente" }
  }
}

/**
 * Agrega o corrige el correo de un paciente desde la agenda, sin abrir la ficha.
 * Solo el doctor actual (como editar la ficha).
 */
export async function setPatientEmail(
  patientId: string,
  email: string
): Promise<{ error?: string; email?: string }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }

  const patient = await prisma.patients.findUnique({
    where: { id: patientId },
    select: { current_doctor_id: true },
  })
  if (!patient || patient.current_doctor_id !== profile.id) {
    return { error: "No autorizado" }
  }

  const mail = resolvePatientEmail(email, false)
  if ("error" in mail) return { error: mail.error }

  try {
    await prisma.patients.update({
      where: { id: patientId },
      data: { email: mail.email },
    })
    revalidatePath(`/patients/${patientId}`)
    revalidatePath("/agenda")
    return { email: mail.email ?? undefined }
  } catch (err) {
    console.error("setPatientEmail:", err)
    return { error: "No se pudo guardar el correo" }
  }
}

export async function saveTreatmentPlan(
  medicalHistoryId: string,
  itemsInput: TreatmentItem[],
  paymentsInput: TreatmentPayment[]
): Promise<{ error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }
  if (!(await verifyPatientAccess(medicalHistoryId, profile.id))) return { error: "No autorizado" }

  // Una action se puede llamar con un POST armado a mano: se valida todo antes de guardar.
  const parsedItems = parseInput(treatmentItemsSchema, itemsInput, HISTORY_LABELS)
  if ("error" in parsedItems) return { error: parsedItems.error }
  const parsedPayments = parseInput(treatmentPaymentsSchema, paymentsInput, HISTORY_LABELS)
  if ("error" in parsedPayments) return { error: parsedPayments.error }

  // Cada doctor guarda solo SUS tratamientos y pagos (created_by): los de otros
  // doctores (el anterior de un traspaso, o quien tiene acceso compartido) quedan
  // como están, y sus montos no se ven aquí (ver canSeeAmount).
  const me = profile.id
  const validItems = parsedItems.data.filter((item) => item.description)
  const validPayments = parsedPayments.data.filter((p) => p.clinicalActivity && p.date)

  try {
    return await prisma.$transaction(async (tx) => {
      const others = await tx.treatment_items.findMany({
        where: { medical_history_id: medicalHistoryId, NOT: { created_by: me } },
        select: { item_number: true },
      })
      const numbers = assignItemNumbers(validItems.length, others.map((o) => o.item_number))
      if (!numbers) {
        return { error: `El plan admite hasta ${MAX_ITEM_NUMBER} tratamientos en total.` }
      }

      await tx.treatment_items.deleteMany({ where: { medical_history_id: medicalHistoryId, created_by: me } })
      if (validItems.length > 0) {
        await tx.treatment_items.createMany({
          data: validItems.map((item, i) => ({
            medical_history_id: medicalHistoryId,
            created_by: me,
            item_number: numbers[i],
            description: item.description,
            cost: new Prisma.Decimal(item.cost || 0),
          })),
        })
      }

      await tx.treatment_payments.deleteMany({ where: { medical_history_id: medicalHistoryId, created_by: me } })
      if (validPayments.length > 0) {
        await tx.treatment_payments.createMany({
          data: validPayments.map((p) => ({
            medical_history_id: medicalHistoryId,
            created_by: me,
            payment_date: new Date(p.date),
            tooth_unit: p.toothUnit || null,
            clinical_activity: p.clinicalActivity,
            cost: new Prisma.Decimal(p.cost || 0),
            payment: new Prisma.Decimal(p.payment || 0),
          })),
        })
      }

      return {}
    })
  } catch (err) {
    console.error("saveTreatmentPlan error:", err)
    return { error: "Error al guardar plan de tratamiento" }
  }
}

// ─── Draft history management ─────────────────────────────────────────────────

export async function confirmMedicalHistory(
  historyId: string,
  patientId: string
): Promise<{ error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }

  // Confirma el doctor actual del paciente (CLAUDE.md, regla 11), no quien creó
  // el borrador: después de un traspaso, el anterior ya no lo puede tocar.
  const history = await prisma.medical_histories.findUnique({
    where: { id: historyId },
    select: { status: true, patient_id: true, patients: { select: { current_doctor_id: true } } },
  })
  if (!history) return { error: "Historia no encontrada" }
  if (history.patients.current_doctor_id !== profile.id) return { error: "No autorizado" }
  if (history.patient_id !== patientId) return { error: "No autorizado" }
  if (history.status !== "draft") return { error: "Esta historia ya fue confirmada" }

  try {
    // Un paciente agendado como nuevo (scheduleNewPatient) queda en "Primera
    // consulta" hasta que el doctor confirma su primera historia: ahí pasa a activo.
    await prisma.$transaction([
      prisma.medical_histories.update({
        where: { id: historyId },
        data: { status: "active" },
      }),
      prisma.patients.updateMany({
        where: { id: patientId, status: "pending_first_visit" },
        data: { status: "active" },
      }),
    ])
    revalidatePath("/patients")
    revalidatePath(`/patients/${patientId}`)
    revalidatePath(`/patients/${patientId}/history/${historyId}`)
    revalidateTag(`dashboard-metrics-${profile.id}`, "max")
    return {}
  } catch (err) {
    console.error("confirmMedicalHistory error:", err)
    return { error: "Error al confirmar la historia. Intenta de nuevo." }
  }
}

export async function discardDraftHistory(
  historyId: string,
  patientId: string
): Promise<{ error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }

  const history = await prisma.medical_histories.findUnique({
    where: { id: historyId },
    select: {
      status: true,
      patient_id: true,
      patients: { select: { current_doctor_id: true } },
      attachments: { select: { file_url: true } },
    },
  })
  if (!history) return { error: "Historia no encontrada" }
  // Igual que al confirmar: descarta el doctor actual del paciente.
  if (history.patients.current_doctor_id !== profile.id) return { error: "No autorizado" }
  if (history.patient_id !== patientId) return { error: "No autorizado" }
  if (history.status !== "draft") {
    return { error: "Solo se pueden descartar historias en borrador" }
  }

  try {
    await Promise.all(history.attachments.map((a) => deleteStorageFile(a.file_url)))
    await prisma.medical_histories.delete({ where: { id: historyId } })
    revalidatePath(`/patients/${patientId}`)
    return {}
  } catch (err) {
    console.error("discardDraftHistory error:", err)
    return { error: "Error al descartar el borrador. Intenta de nuevo." }
  }
}

export async function cleanupOrphanedDrafts(patientId: string): Promise<void> {
  const profile = await requireActiveProfile()
  if (!profile) return

  const cutoff = new Date(Date.now() - 30 * 60 * 1000)

  try {
    const staleDrafts = await prisma.medical_histories.findMany({
      where: {
        patient_id: patientId,
        doctor_id: profile.id,
        // Solo si el paciente sigue siendo suyo: tras un traspaso no le borra nada.
        patients: { current_doctor_id: profile.id },
        ...emptyDraftWhere,
        created_at: { lt: cutoff },
      },
      select: {
        id: true,
        attachments: { select: { file_url: true } },
      },
    })

    if (staleDrafts.length === 0) return

    await Promise.all(
      staleDrafts.flatMap((d) => d.attachments.map((a) => deleteStorageFile(a.file_url)))
    )

    await prisma.medical_histories.deleteMany({
      where: { id: { in: staleDrafts.map((d) => d.id) } },
    })

    revalidatePath(`/patients/${patientId}`)
  } catch (err) {
    console.error("cleanupOrphanedDrafts error:", err)
  }
}
