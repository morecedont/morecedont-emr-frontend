"use server"

import { revalidatePath, updateTag } from "next/cache"
import { headers } from "next/headers"
import { isAPIError } from "better-auth/api"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { requireActiveProfile } from "@/lib/session"
import { audit, enforceRateLimit } from "@/lib/audit"
import { WINDOW_15_MIN } from "@/lib/rate-limit"
import { Prisma } from "@prisma/client"
import { PHONE_TAKEN_MESSAGE, SPECIALTIES, normalizePhone } from "@/lib/validation"

// Datos propios del doctor (pantalla /perfil). Cada action trabaja solo sobre el
// perfil de la sesión: no recibe ids.

export type ProfileUpdate = {
  fullName: string
  phone: string
  licenseNumber: string
  specialty: string
}

export async function updateProfile(
  data: ProfileUpdate
): Promise<{ error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }

  const fullName = data.fullName?.trim() ?? ""
  const licenseNumber = data.licenseNumber?.trim() ?? ""
  const phone = normalizePhone(data.phone ?? "")
  if (!fullName) return { error: "El nombre completo es requerido." }
  if (fullName.length > 120) return { error: "El nombre puede tener hasta 120 caracteres." }
  if (!phone) return { error: "Revisa el número de teléfono: escribe el número completo, por ejemplo 412 123 4567." }
  if (licenseNumber.length < 4 || licenseNumber.length > 40) {
    return { error: "El número de licencia debe tener entre 4 y 40 caracteres." }
  }
  // Se acepta la especialidad que ya tenía aunque no esté en la lista actual.
  const specialtyOk =
    (SPECIALTIES as readonly string[]).includes(data.specialty) || data.specialty === profile.specialty
  if (!specialtyOk) return { error: "Selecciona una especialidad." }

  // Un teléfono por cuenta (índice único profiles_phone_key).
  const phoneOwner = await prisma.profiles.findUnique({ where: { phone }, select: { id: true } })
  if (phoneOwner && phoneOwner.id !== profile.id) return { error: PHONE_TAKEN_MESSAGE }

  try {
    await prisma.$transaction([
      prisma.profiles.update({
        where: { id: profile.id },
        data: {
          full_name: fullName,
          phone,
          license_number: licenseNumber,
          specialty: data.specialty,
        },
      }),
      prisma.user.update({ where: { id: profile.id }, data: { name: fullName } }),
    ])
  } catch (err) {
    // Otra cuenta guardó el mismo teléfono entre la revisión y el update.
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      return { error: PHONE_TAKEN_MESSAGE }
    }
    console.error("updateProfile:", err)
    return { error: "No se pudieron guardar los cambios. Intenta de nuevo." }
  }

  updateTag(`profile-${profile.id}`)
  revalidatePath("/perfil")
  return {}
}

// ── Contraseña ──────────────────────────────────────────────────────────────

export async function changePassword(
  currentPassword: string,
  newPassword: string
): Promise<{ error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }
  if (!currentPassword) return { error: "Ingresa tu contraseña actual." }
  if (!newPassword || newPassword.length < 8) return { error: "La contraseña nueva debe tener al menos 8 caracteres." }
  if (newPassword.length > 72) return { error: "La contraseña nueva puede tener hasta 72 caracteres." }
  if (newPassword === currentPassword) return { error: "La contraseña nueva tiene que ser distinta de la actual." }
  const limited = await enforceRateLimit(
    [{ scope: "password-check:user", value: profile.id, limit: 5, windowSeconds: WINDOW_15_MIN }],
    { actorId: profile.id, targetId: profile.id }
  )
  if (limited) return { error: limited }

  try {
    // Cierra las otras sesiones abiertas; esta sigue activa.
    await auth.api.changePassword({
      body: { currentPassword, newPassword, revokeOtherSessions: true },
      headers: await headers(),
    })
  } catch (err) {
    if (isAPIError(err)) return { error: "La contraseña actual no es correcta." }
    console.error("changePassword:", err)
    return { error: "No se pudo cambiar la contraseña. Intenta de nuevo." }
  }
  await audit({ action: "password.changed", actorId: profile.id, targetId: profile.id })
  return {}
}
