"use server"

import { revalidatePath, revalidateTag } from "next/cache"
import { prisma } from "@/lib/prisma"
import { requireActiveProfile } from "@/lib/session"
import { Prisma } from "@prisma/client"
import { isOwnClinic } from "@/lib/clinic-access"
import {
  CLINIC_ERRORS,
  cleanClinicInput,
  clinicDeleteBlock,
  isDuplicateClinicName,
  type ClinicInput,
} from "@/lib/clinic-rules"

// Cada doctor registra sus propias clínicas y solo ve, elige, edita y elimina las
// suyas (clinics.created_by). Una clínica no se comparte con otros doctores.

type ClinicResult = { id: string; name: string; address: string | null; phone: string | null }

const clinicSelect = { id: true, name: true, address: true, phone: true } as const

/** Las clínicas del doctor de la sesión. Con texto, filtra por nombre. */
export async function searchClinics(query: string): Promise<ClinicResult[]> {
  const profile = await requireActiveProfile()
  if (!profile) return []
  const q = (query ?? "").trim().slice(0, 120)

  return prisma.clinics.findMany({
    where: {
      created_by: profile.id,
      ...(q ? { name: { contains: q, mode: Prisma.QueryMode.insensitive } } : {}),
    },
    select: clinicSelect,
    orderBy: { name: "asc" },
    take: 20,
  })
}

async function ownClinicNames(doctorId: string) {
  return prisma.clinics.findMany({ where: { created_by: doctorId }, select: { id: true, name: true } })
}

function isUniqueViolation(err: unknown) {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002"
}

function afterClinicChange() {
  revalidateTag("doctor-clinics", "max")
  revalidatePath("/clinics")
  revalidatePath("/patients")
  revalidatePath("/agenda")
}

/** Crea una clínica nueva del doctor. Nunca lo asocia a la clínica de otro doctor. */
export async function createClinic(
  data: ClinicInput
): Promise<{ clinic?: ClinicResult; error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }

  const clean = cleanClinicInput(data)
  if ("error" in clean) return { error: clean.error }
  if (isDuplicateClinicName(clean.data.name, await ownClinicNames(profile.id))) {
    return { error: CLINIC_ERRORS.duplicate }
  }

  try {
    const clinic = await prisma.$transaction(async (tx) => {
      const created = await tx.clinics.create({
        data: { ...clean.data, created_by: profile.id },
        select: clinicSelect,
      })
      // doctor_clinics se sigue escribiendo (solo el dueño) para las lecturas viejas.
      await tx.doctor_clinics.create({ data: { doctor_id: profile.id, clinic_id: created.id } })
      return created
    })
    afterClinicChange()
    return { clinic }
  } catch (err) {
    // El índice único (created_by, nombre) cubre dos envíos al mismo tiempo.
    if (isUniqueViolation(err)) return { error: CLINIC_ERRORS.duplicate }
    console.error("createClinic error:", err)
    return { error: "No se pudo crear la clínica. Intenta de nuevo." }
  }
}

/** Cambia nombre, dirección o teléfono. Solo el doctor que la registró. */
export async function updateClinic(
  clinicId: string,
  data: ClinicInput
): Promise<{ clinic?: ClinicResult; error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }
  if (!(await isOwnClinic(profile.id, clinicId))) return { error: "No autorizado" }

  const clean = cleanClinicInput(data)
  if ("error" in clean) return { error: clean.error }
  if (isDuplicateClinicName(clean.data.name, await ownClinicNames(profile.id), clinicId)) {
    return { error: CLINIC_ERRORS.duplicate }
  }

  try {
    const clinic = await prisma.clinics.update({
      where: { id: clinicId },
      data: clean.data,
      select: clinicSelect,
    })
    afterClinicChange()
    return { clinic }
  } catch (err) {
    if (isUniqueViolation(err)) return { error: CLINIC_ERRORS.duplicate }
    console.error("updateClinic error:", err)
    return { error: "No se pudieron guardar los datos de la clínica. Intenta de nuevo." }
  }
}

/**
 * Elimina una clínica del doctor, solo si ninguna historia ni ninguna cita la usa.
 * Las citas tienen la clínica con borrado en cascada: sin este control se perderían.
 */
export async function deleteClinic(clinicId: string): Promise<{ success?: true; error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }
  if (!(await isOwnClinic(profile.id, clinicId))) return { error: "No autorizado" }

  try {
    const blocked = await prisma.$transaction(async (tx) => {
      const [histories, appointments] = await Promise.all([
        tx.medical_histories.count({ where: { clinic_id: clinicId } }),
        tx.appointments.count({ where: { clinic_id: clinicId } }),
      ])
      const block = clinicDeleteBlock(histories, appointments)
      if (block) return block
      await tx.clinics.delete({ where: { id: clinicId } })
      return null
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable })
    if (blocked) return { error: blocked }
    afterClinicChange()
    return { success: true }
  } catch (err) {
    console.error("deleteClinic error:", err)
    return { error: "No se pudo eliminar la clínica. Intenta de nuevo." }
  }
}
