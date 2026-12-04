"use server"

import { revalidatePath } from "next/cache"
import { requireActiveProfile } from "@/lib/session"
import { prisma } from "@/lib/prisma"
import { audit } from "@/lib/audit"
import { getPatientRole, isAccessLevel, isOwner } from "@/lib/patient-access"

// Acceso compartido a un paciente (lib/patient-access-rules.ts). Solo el doctor
// actual da, cambia o quita accesos, y solo a doctores activos.

export async function grantPatientAccess(
  patientId: string,
  doctorId: string,
  level: string
): Promise<{ success?: boolean; error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }
  if (!isAccessLevel(level)) return { error: "Nivel de acceso no válido" }
  if (!isOwner(await getPatientRole(patientId, profile.id))) return { error: "No autorizado" }
  if (doctorId === profile.id) return { error: "Ya atiendes a este paciente" }

  const target = await prisma.profiles.findUnique({
    where: { id: doctorId },
    select: { role: true, status: true },
  })
  if (!target || target.role !== "doctor" || target.status !== "active") {
    return { error: "Doctor no encontrado o no activo" }
  }

  try {
    const existing = await prisma.patient_access.findUnique({
      where: { patient_id_doctor_id: { patient_id: patientId, doctor_id: doctorId } },
      select: { level: true },
    })
    await prisma.patient_access.upsert({
      where: { patient_id_doctor_id: { patient_id: patientId, doctor_id: doctorId } },
      create: { patient_id: patientId, doctor_id: doctorId, level, granted_by: profile.id },
      update: { level, granted_by: profile.id, updated_at: new Date() },
    })
    if (existing?.level !== level) {
      await audit({
        action: existing ? "patient_access.changed" : "patient_access.granted",
        actorId: profile.id,
        targetId: doctorId,
        metadata: { patientId, level, ...(existing ? { previousLevel: existing.level } : {}) },
      })
    }
  } catch (err) {
    console.error("grantPatientAccess:", err)
    return { error: "No se pudo guardar el acceso. Intenta de nuevo." }
  }

  revalidatePath(`/patients/${patientId}`)
  return { success: true }
}

export async function revokePatientAccess(
  patientId: string,
  doctorId: string
): Promise<{ success?: boolean; error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }
  if (!isOwner(await getPatientRole(patientId, profile.id))) return { error: "No autorizado" }

  try {
    const { count } = await prisma.patient_access.deleteMany({
      where: { patient_id: patientId, doctor_id: doctorId },
    })
    if (count > 0) {
      await audit({
        action: "patient_access.revoked",
        actorId: profile.id,
        targetId: doctorId,
        metadata: { patientId },
      })
    }
  } catch (err) {
    console.error("revokePatientAccess:", err)
    return { error: "No se pudo quitar el acceso. Intenta de nuevo." }
  }

  revalidatePath(`/patients/${patientId}`)
  return { success: true }
}
