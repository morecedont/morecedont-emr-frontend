"use server"

import { revalidatePath, updateTag } from "next/cache"
import { headers } from "next/headers"
import { prisma } from "@/lib/prisma"
import { requireActiveProfile } from "@/lib/session"
import { isAPIError } from "better-auth/api"
import { auth, siteUrl } from "@/lib/auth"
import {
  sendReactivationEmail,
  sendRejectionEmail,
  sendSuspensionEmail,
  sendTwoFactorResetEmail,
  sendWelcomeEmail,
} from "@/lib/resend"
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
  // Una cuenta suspendida vuelve con reactivateDoctor, que pide la contraseña del admin.
  if (doctor.status === "suspended") return { error: "La cuenta está suspendida. Usa Reactivar." }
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
  // Solo solicitudes: una cuenta que ya trabaja (con pacientes) se suspende, no se rechaza.
  if (doctor.status !== "pending") {
    return { error: "Solo se pueden rechazar solicitudes pendientes. Para una cuenta activa, usa Suspender." }
  }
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

const SUSPEND_REASON_MAX = 500

// Las acciones del admin que piden su contraseña comparten el límite de 5 intentos
// cada 15 minutos con cambiar la contraseña y el 2FA.
async function checkAdminPassword(
  adminId: string,
  targetId: string,
  password: string
): Promise<string | null> {
  if (!password) return "Ingresa tu contraseña."
  const limited = await enforceRateLimit(
    [{ scope: "password-check:user", value: adminId, limit: 5, windowSeconds: WINDOW_15_MIN }],
    { actorId: adminId, targetId }
  )
  if (limited) return limited
  try {
    await auth.api.verifyPassword({ body: { password }, headers: await headers() })
    return null
  } catch (err) {
    if (isAPIError(err)) return "Tu contraseña no es correcta."
    console.error("checkAdminPassword:", err)
    return "No se pudo comprobar tu contraseña. Intenta de nuevo."
  }
}

/**
 * Suspende una cuenta activa (por ejemplo, un doctor que dejó la clínica o una
 * cuenta comprometida). Pide la contraseña del admin. Cierra todas sus sesiones y
 * sus dispositivos de confianza: en la siguiente navegación cae en
 * /cuenta-suspendida y ninguna action le responde. Sus pacientes se quedan con él
 * hasta que un admin los traspase. El motivo (opcional) va en rejection_reason y
 * en el correo, no en audit_log. Se revierte con reactivateDoctor.
 */
export async function suspendDoctor(
  doctorId: string,
  reason: string | null | undefined,
  adminPassword: string
): Promise<{ error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile || profile.role !== "admin") return { error: "No autorizado" }
  if (typeof doctorId !== "string" || !doctorId) return { error: "Cuenta no encontrada" }
  if (doctorId === profile.id) return { error: "No puedes suspender tu propia cuenta." }
  const suspensionReason = typeof reason === "string" ? reason.trim() || null : null
  if (suspensionReason && suspensionReason.length > SUSPEND_REASON_MAX) {
    return { error: `El motivo puede tener hasta ${SUSPEND_REASON_MAX} caracteres.` }
  }
  const wrong = await checkAdminPassword(profile.id, doctorId, adminPassword)
  if (wrong) return { error: wrong }

  const target = await prisma.profiles
    .findUnique({ where: { id: doctorId }, select: { status: true, email: true, full_name: true } })
    .catch(() => null)
  if (!target) return { error: "Cuenta no encontrada" }
  if (target.status === "suspended") return { error: "La cuenta ya está suspendida." }
  if (target.status !== "active") return { error: "Solo se pueden suspender cuentas activas." }

  try {
    await prisma.$transaction([
      prisma.profiles.update({
        where: { id: doctorId },
        data: { status: "suspended", rejection_reason: suspensionReason },
      }),
      prisma.session.deleteMany({ where: { userId: doctorId } }),
      // Dispositivos de confianza: identifier "trust-device-…", value = id de la cuenta.
      prisma.verification.deleteMany({ where: { value: doctorId, identifier: { startsWith: "trust-device-" } } }),
    ])
  } catch (err) {
    console.error("suspendDoctor:", err)
    return { error: "No se pudo suspender la cuenta. Intenta de nuevo." }
  }
  await audit({ action: "doctor.suspended", actorId: profile.id, targetId: doctorId })

  try {
    await sendSuspensionEmail({
      to: target.email,
      name: target.full_name,
      reason: suspensionReason,
      supportUrl: "mailto:soporte@morecedont.online",
    })
  } catch (err) {
    console.error("suspendDoctor — email error:", err)
    // La suspensión ya se hizo; no se revierte por un fallo del mail.
  }

  revalidatePath("/solicitudes")
  updateTag(`profile-${doctorId}`)
  return {}
}

/** Reactiva una cuenta suspendida. Pide la contraseña del admin. Entra con su 2FA de siempre. */
export async function reactivateDoctor(
  doctorId: string,
  adminPassword: string
): Promise<{ error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile || profile.role !== "admin") return { error: "No autorizado" }
  if (typeof doctorId !== "string" || !doctorId) return { error: "Cuenta no encontrada" }
  const wrong = await checkAdminPassword(profile.id, doctorId, adminPassword)
  if (wrong) return { error: wrong }

  const target = await prisma.profiles
    .findUnique({ where: { id: doctorId }, select: { status: true, email: true, full_name: true } })
    .catch(() => null)
  if (!target) return { error: "Cuenta no encontrada" }
  if (target.status !== "suspended") return { error: "La cuenta no está suspendida." }

  await prisma.profiles.update({
    where: { id: doctorId },
    data: { status: "active", rejection_reason: null },
  })
  await audit({ action: "doctor.reactivated", actorId: profile.id, targetId: doctorId })

  try {
    await sendReactivationEmail({ to: target.email, name: target.full_name, loginUrl: `${siteUrl()}/login` })
  } catch (err) {
    console.error("reactivateDoctor — email error:", err)
  }

  revalidatePath("/solicitudes")
  updateTag(`profile-${doctorId}`)
  return {}
}

/** Contador del sidebar: solicitudes que esperan aprobación. 0 si no es admin. */
export async function getPendingRequestsCount(): Promise<number> {
  const profile = await requireActiveProfile()
  if (!profile || profile.role !== "admin") return 0
  return countPendingRequests()
}
