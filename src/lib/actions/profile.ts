"use server"

import { createHmac, randomInt, timingSafeEqual } from "node:crypto"
import { revalidatePath, updateTag } from "next/cache"
import { headers } from "next/headers"
import { isAPIError } from "better-auth/api"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { requireActiveProfile } from "@/lib/session"
import { SPECIALTIES, normalizePhone } from "@/lib/validation"
import { sendWhatsAppCode } from "@/lib/whatsapp"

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
): Promise<{ error?: string; phoneChanged?: boolean }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }

  const fullName = data.fullName?.trim() ?? ""
  const licenseNumber = data.licenseNumber?.trim() ?? ""
  const phone = normalizePhone(data.phone ?? "")
  if (!fullName) return { error: "El nombre completo es requerido." }
  if (fullName.length > 120) return { error: "El nombre puede tener hasta 120 caracteres." }
  if (!phone) return { error: "Incluye el código de país en el teléfono, por ejemplo +58 412 123 4567." }
  if (licenseNumber.length < 4 || licenseNumber.length > 40) {
    return { error: "El número de licencia debe tener entre 4 y 40 caracteres." }
  }
  // Se acepta la especialidad que ya tenía aunque no esté en la lista actual.
  const specialtyOk =
    (SPECIALTIES as readonly string[]).includes(data.specialty) || data.specialty === profile.specialty
  if (!specialtyOk) return { error: "Selecciona una especialidad." }

  const phoneChanged = phone !== profile.phone
  try {
    await prisma.$transaction([
      prisma.profiles.update({
        where: { id: profile.id },
        data: {
          full_name: fullName,
          phone,
          license_number: licenseNumber,
          specialty: data.specialty,
          // Un teléfono nuevo hay que volver a verificarlo.
          ...(phoneChanged ? { phone_verified_at: null } : {}),
        },
      }),
      prisma.user.update({ where: { id: profile.id }, data: { name: fullName } }),
      ...(phoneChanged
        ? [prisma.verification.deleteMany({ where: { identifier: phoneIdentifier(profile.id) } })]
        : []),
    ])
  } catch (err) {
    console.error("updateProfile:", err)
    return { error: "No se pudieron guardar los cambios. Intenta de nuevo." }
  }

  updateTag(`profile-${profile.id}`)
  revalidatePath("/perfil")
  return { phoneChanged }
}

// ── Verificación del teléfono por WhatsApp ──────────────────────────────────
// El código (6 dígitos) se guarda como HMAC en la tabla verification, junto con
// el teléfono al que se mandó y los intentos: "<hmac>:<telefono>:<intentos>".

const PHONE_CODE_TTL_MS = 10 * 60 * 1000
const PHONE_CODE_WAIT_MS = 60 * 1000
const PHONE_CODE_ATTEMPTS = 3

function phoneIdentifier(userId: string) {
  return `phone-verification:${userId}`
}

function hashCode(code: string, userId: string): string {
  const secret = process.env.BETTER_AUTH_SECRET
  if (!secret) throw new Error("BETTER_AUTH_SECRET no está configurado")
  return createHmac("sha256", secret).update(`${userId}:${code}`).digest("hex")
}

export async function sendPhoneCode(): Promise<{ error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }
  const phone = profile.phone ? normalizePhone(profile.phone) : null
  if (!phone) return { error: "Primero guarda un teléfono con código de país." }
  if (profile.phone_verified_at) return { error: "Tu teléfono ya está verificado." }

  const identifier = phoneIdentifier(profile.id)
  const last = await prisma.verification.findFirst({
    where: { identifier },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true },
  })
  if (last && Date.now() - last.createdAt.getTime() < PHONE_CODE_WAIT_MS) {
    return { error: "Espera un minuto antes de pedir otro código." }
  }

  const code = randomInt(0, 1_000_000).toString().padStart(6, "0")
  await prisma.$transaction([
    prisma.verification.deleteMany({ where: { identifier } }),
    prisma.verification.create({
      data: {
        identifier,
        value: `${hashCode(code, profile.id)}:${phone}:0`,
        expiresAt: new Date(Date.now() + PHONE_CODE_TTL_MS),
      },
    }),
  ])

  try {
    await sendWhatsAppCode(phone, code)
  } catch (err) {
    console.error("sendPhoneCode:", err)
    // Sin mensaje enviado, el código no sirve: se borra para poder pedir otro ya.
    await prisma.verification.deleteMany({ where: { identifier } })
    return { error: "No pudimos enviar el mensaje por WhatsApp. Intenta de nuevo en unos minutos." }
  }
  return {}
}

export async function verifyPhoneCode(code: string): Promise<{ error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }
  const otp = code?.replace(/\s/g, "") ?? ""
  if (!/^\d{6}$/.test(otp)) return { error: "El código tiene 6 dígitos." }

  const identifier = phoneIdentifier(profile.id)
  const row = await prisma.verification.findFirst({ where: { identifier } })
  if (!row || row.expiresAt < new Date()) {
    return { error: "El código venció o no existe. Pide uno nuevo." }
  }

  const [storedHash, sentTo, attemptsRaw] = row.value.split(":")
  const attempts = Number(attemptsRaw) || 0
  if (attempts >= PHONE_CODE_ATTEMPTS) {
    return { error: "Demasiados intentos. Pide un código nuevo." }
  }
  // Si cambió el teléfono después de pedir el código, ese código ya no vale.
  if (sentTo !== normalizePhone(profile.phone ?? "")) {
    await prisma.verification.deleteMany({ where: { identifier } })
    return { error: "El código era para otro número. Pide uno nuevo." }
  }

  const expected = Buffer.from(storedHash, "hex")
  const given = Buffer.from(hashCode(otp, profile.id), "hex")
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    await prisma.verification.update({
      where: { id: row.id },
      data: { value: `${storedHash}:${sentTo}:${attempts + 1}` },
    })
    return attempts + 1 >= PHONE_CODE_ATTEMPTS
      ? { error: "Demasiados intentos. Pide un código nuevo." }
      : { error: "El código no es correcto." }
  }

  await prisma.$transaction([
    prisma.profiles.update({ where: { id: profile.id }, data: { phone_verified_at: new Date() } }),
    prisma.verification.deleteMany({ where: { identifier } }),
  ])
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
  return {}
}
