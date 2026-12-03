"use server"

import { revalidatePath, updateTag } from "next/cache"
import { headers } from "next/headers"
import { prisma } from "@/lib/prisma"
import { requireActiveProfile } from "@/lib/session"
import { isAPIError } from "better-auth/api"
import { auth, siteUrl } from "@/lib/auth"
import { sendRejectionEmail, sendTwoFactorResetEmail, sendWelcomeEmail } from "@/lib/resend"
import { countPendingRequests } from "@/lib/data/pending-requests"
import { audit, enforceRateLimit } from "@/lib/audit"
import { WINDOW_15_MIN } from "@/lib/rate-limit"

export async function approveDoctor(
  doctorId: string
): Promise<{ error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile || profile.role !== "admin") return { error: "No autorizado" }

  const doctor = await prisma.profiles.findUnique({
    where: { id: doctorId },
    include: { user: { select: { emailVerified: true } } },
  })
  if (!doctor) return { error: "Doctor no encontrado" }
  if (doctor.status === "active") return { error: "El doctor ya está activo" }
  if (!doctor.user.emailVerified) return { error: "El doctor todavía no confirmó su correo" }

  await prisma.profiles.update({
    where: { id: doctorId },
    data: { status: "active" },
  })
  await audit({ action: "doctor.approved", actorId: profile.id, targetId: doctorId })

  try {
    const origin = siteUrl()
    await sendWelcomeEmail({
      to: doctor.email,
      doctorName: doctor.full_name,
      specialty: doctor.specialty ?? "Odontología General",
      loginUrl: `${origin}/login`,
    })
  } catch (err) {
    console.error("approveDoctor — email error:", err)
    // El status ya fue actualizado; no revertimos por fallo de email.
  }

  revalidatePath("/solicitudes")
  // updateTag (no revalidateTag "max"): el cambio de status tiene que verse en la
  // próxima request del doctor. Con "max" la primera lectura devolvía el perfil
  // viejo y el layout lo mandaba a /login una vez antes de dejarlo entrar.
  updateTag(`profile-${doctorId}`)
  return {}
}

export async function rejectDoctor(
  doctorId: string,
  reason?: string
): Promise<{ error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile || profile.role !== "admin") return { error: "No autorizado" }

  const doctor = await prisma.profiles.findUnique({
    where: { id: doctorId },
    include: { user: { select: { emailVerified: true } } },
  })
  if (!doctor) return { error: "Doctor no encontrado" }
  if (doctor.status === "rejected") return { error: "La solicitud ya está rechazada" }
  const rejectionReason = reason?.trim() || null

  await prisma.profiles.update({
    where: { id: doctorId },
    data: {
      status: "rejected",
      rejection_reason: rejectionReason,
    },
  })
  // El motivo no se copia al registro: queda en el perfil.
  await audit({ action: "doctor.rejected", actorId: profile.id, targetId: doctorId })

  // Solo a correos confirmados: si nadie lo confirmó, puede ser de otra persona
  // y no tiene que recibir el motivo. Si el envío falla, el rechazo se mantiene.
  if (doctor.user.emailVerified) {
    try {
      await sendRejectionEmail({
        to: doctor.email,
        name: doctor.full_name,
        reason: rejectionReason,
        loginUrl: `${siteUrl()}/login`,
      })
    } catch (err) {
      console.error("rejectDoctor — email error:", err)
    }
  }

  revalidatePath("/solicitudes")
  // updateTag (no revalidateTag "max"): el cambio de status tiene que verse en la
  // próxima request del doctor. Con "max" la primera lectura devolvía el perfil
  // viejo y el layout lo mandaba a /login una vez antes de dejarlo entrar.
  updateTag(`profile-${doctorId}`)
  return {}
}

/**
 * Reinicia el 2FA de otra cuenta activa (perdió el teléfono y los códigos de
 * respaldo). Pide la contraseña del admin. Borra el secreto, los códigos y los
 * dispositivos de confianza, y cierra sus sesiones: en el próximo login la cuenta
 * entra con su contraseña y tiene que configurar el 2FA otra vez. Le avisa por mail.
 */
export async function resetTwoFactor(
  userId: string,
  adminPassword: string
): Promise<{ error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile || profile.role !== "admin") return { error: "No autorizado" }
  if (userId === profile.id) {
    return { error: "Para tu propia cuenta usa la tarjeta de Mi perfil." }
  }
  if (!adminPassword) return { error: "Ingresa tu contraseña." }
  const limited = await enforceRateLimit(
    [{ scope: "password-check:user", value: profile.id, limit: 5, windowSeconds: WINDOW_15_MIN }],
    { actorId: profile.id, targetId: userId }
  )
  if (limited) return { error: limited }

  try {
    await auth.api.verifyPassword({ body: { password: adminPassword }, headers: await headers() })
  } catch (err) {
    if (isAPIError(err)) return { error: "Tu contraseña no es correcta." }
    console.error("resetTwoFactor — verifyPassword:", err)
    return { error: "No se pudo reiniciar. Intenta de nuevo." }
  }

  const target = await prisma.profiles.findUnique({
    where: { id: userId },
    select: { status: true, email: true, full_name: true },
  })
  if (!target || target.status !== "active") return { error: "Cuenta no encontrada" }

  try {
    await prisma.$transaction([
      prisma.twoFactor.deleteMany({ where: { userId } }),
      prisma.user.update({ where: { id: userId }, data: { twoFactorEnabled: false } }),
      prisma.session.deleteMany({ where: { userId } }),
      // Dispositivos de confianza: identifier "trust-device-…", value = id de la cuenta.
      prisma.verification.deleteMany({ where: { value: userId, identifier: { startsWith: "trust-device-" } } }),
    ])
  } catch (err) {
    console.error("resetTwoFactor:", err)
    return { error: "No se pudo reiniciar. Intenta de nuevo." }
  }
  await audit({ action: "two_factor.reset_by_admin", actorId: profile.id, targetId: userId })

  try {
    const origin = siteUrl()
    await sendTwoFactorResetEmail({ to: target.email, name: target.full_name, loginUrl: `${origin}/login` })
  } catch (err) {
    console.error("resetTwoFactor — email error:", err)
    // El reinicio ya se hizo; no se revierte por un fallo del mail.
  }

  revalidatePath("/solicitudes")
  return {}
}

/** Contador del sidebar: solicitudes que esperan aprobación. 0 si no es admin. */
export async function getPendingRequestsCount(): Promise<number> {
  const profile = await requireActiveProfile()
  if (!profile || profile.role !== "admin") return 0
  return countPendingRequests()
}
