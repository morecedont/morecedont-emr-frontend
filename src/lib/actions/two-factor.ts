"use server"

import { after } from "next/server"
import { redirect } from "next/navigation"
import { headers } from "next/headers"
import { isAPIError } from "better-auth/api"
import { auth, siteUrl } from "@/lib/auth"
import { audit, enforceRateLimit, type AuditAction } from "@/lib/audit"
import { WINDOW_15_MIN } from "@/lib/rate-limit"
import { sendTwoFactorChangedEmail } from "@/lib/resend"
import { getSession, requireActiveProfile, requireActiveProfileForTwoFactorSetup } from "@/lib/session"

// 2FA de la cuenta de la sesión (pantalla /configurar-2fa y tarjeta de /perfil).
// Ninguna action recibe ids: todas trabajan sobre la sesión.

function apiErrorCode(err: unknown): string | undefined {
  return isAPIError(err) ? (err.body as { code?: string } | undefined)?.code : undefined
}

const WRONG_PASSWORD = "La contraseña no es correcta."

type Profile = { id: string; email: string; full_name: string }

// Las acciones que piden la contraseña comparten el límite con changePassword y
// el reinicio de 2FA del admin: 5 intentos cada 15 minutos por cuenta.
function passwordCheckLimit(profile: Profile) {
  return enforceRateLimit(
    [{ scope: "password-check:user", value: profile.id, limit: 5, windowSeconds: WINDOW_15_MIN }],
    { actorId: profile.id, targetId: profile.id }
  )
}

// Cada cambio del 2FA queda en audit_log y le llega un aviso por correo al dueño.
// El correo sale con after(): un fallo de Resend no corta la acción.
async function recordChange(
  profile: Profile,
  action: AuditAction,
  change: "enabled" | "backup_codes" | "restarted"
) {
  await audit({ action, actorId: profile.id, targetId: profile.id })
  after(async () => {
    try {
      await sendTwoFactorChangedEmail({
        to: profile.email,
        name: profile.full_name,
        change,
        profileUrl: `${siteUrl()}/perfil`,
      })
    } catch (err) {
      console.error("twoFactor — email:", err)
    }
  })
}

export type TwoFactorSetup = {
  /** otpauth://… para el QR. */
  totpURI: string
  /** La clave en texto, para escribirla a mano si no se puede escanear. */
  secret: string
  backupCodes: string[]
}

/**
 * Paso 1 de la configuración: con la contraseña, crea el secreto TOTP (todavía sin
 * activar) y los códigos de respaldo. El 2FA queda activo recién cuando se
 * confirma un código de la app (confirmTwoFactorSetup).
 */
export async function startTwoFactorSetup(
  password: string
): Promise<{ error?: string; alreadyEnabled?: boolean; setup?: TwoFactorSetup }> {
  const profile = await requireActiveProfileForTwoFactorSetup()
  if (!profile) return { error: "No autorizado" }
  const session = await getSession()
  if (session?.user.twoFactorEnabled) {
    return { alreadyEnabled: true, error: "Tu cuenta ya tiene la verificación en dos pasos activa." }
  }
  if (!password) return { error: "Ingresa tu contraseña." }
  const limited = await passwordCheckLimit(profile)
  if (limited) return { error: limited }

  try {
    const result = await auth.api.enableTwoFactor({
      body: { password, method: "totp", issuer: "Morecedont" },
      headers: await headers(),
    })
    if (result.method !== "totp" || !("totpURI" in result) || !result.totpURI) {
      throw new Error("enableTwoFactor no devolvió el URI de TOTP")
    }
    const secret = new URL(result.totpURI).searchParams.get("secret") ?? ""
    return { setup: { totpURI: result.totpURI, secret, backupCodes: result.backupCodes ?? [] } }
  } catch (err) {
    const code = apiErrorCode(err)
    if (code === "INVALID_PASSWORD") return { error: WRONG_PASSWORD }
    if (code === "TOTP_ALREADY_ENABLED") {
      return { alreadyEnabled: true, error: "Tu cuenta ya tiene la verificación en dos pasos activa." }
    }
    console.error("startTwoFactorSetup:", err)
    return { error: "No se pudo empezar la configuración. Intenta de nuevo." }
  }
}

/**
 * Paso 2: el primer código de la app confirma que quedó bien configurada y activa
 * el 2FA. Better Auth renueva la sesión (nextCookies escribe la cookie nueva).
 */
export async function confirmTwoFactorSetup(code: string): Promise<{ error?: string }> {
  const profile = await requireActiveProfileForTwoFactorSetup()
  if (!profile) return { error: "No autorizado" }
  const otp = code?.replace(/\s/g, "") ?? ""
  if (!/^\d{6}$/.test(otp)) return { error: "El código tiene 6 dígitos." }
  const limited = await enforceRateLimit(
    [{ scope: "two-factor-confirm:user", value: profile.id, limit: 10, windowSeconds: WINDOW_15_MIN }],
    { actorId: profile.id, targetId: profile.id }
  )
  if (limited) return { error: limited }

  try {
    await auth.api.verifyTOTP({ body: { code: otp }, headers: await headers() })
  } catch (err) {
    const errCode = apiErrorCode(err)
    if (errCode === "TOTP_NOT_ENABLED") {
      return { error: "La configuración se reinició. Vuelve a empezar desde el primer paso." }
    }
    if (!isAPIError(err)) {
      console.error("confirmTwoFactorSetup:", err)
      return { error: "No se pudo verificar el código. Intenta de nuevo." }
    }
    return {
      error: "El código no es correcto. Revisa que sea el de Morecedont y que la hora del teléfono esté bien.",
    }
  }
  await recordChange(profile, "two_factor.enabled", "enabled")
  return {}
}

/** Genera 10 códigos de respaldo nuevos. Los anteriores dejan de servir. */
export async function regenerateBackupCodes(
  password: string
): Promise<{ error?: string; backupCodes?: string[] }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }
  if (!password) return { error: "Ingresa tu contraseña." }
  const limited = await passwordCheckLimit(profile)
  if (limited) return { error: limited }

  let backupCodes: string[]
  try {
    const result = await auth.api.generateBackupCodes({ body: { password }, headers: await headers() })
    backupCodes = result.backupCodes
  } catch (err) {
    if (apiErrorCode(err) === "INVALID_PASSWORD") return { error: WRONG_PASSWORD }
    console.error("regenerateBackupCodes:", err)
    return { error: "No se pudieron generar los códigos. Intenta de nuevo." }
  }
  await recordChange(profile, "two_factor.backup_codes_regenerated", "backup_codes")
  return { backupCodes }
}

/**
 * Cambiar de app o de teléfono: borra la configuración actual y lleva a
 * /configurar-2fa. Como el 2FA es obligatorio, la cuenta no puede usar la app
 * hasta terminar de configurarlo otra vez.
 */
export async function restartTwoFactorSetup(password: string): Promise<{ error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }
  if (!password) return { error: "Ingresa tu contraseña." }
  const limited = await passwordCheckLimit(profile)
  if (limited) return { error: limited }

  try {
    await auth.api.disableTwoFactor({ body: { password }, headers: await headers() })
  } catch (err) {
    if (apiErrorCode(err) === "INVALID_PASSWORD") return { error: WRONG_PASSWORD }
    console.error("restartTwoFactorSetup:", err)
    return { error: "No se pudo reiniciar la configuración. Intenta de nuevo." }
  }
  await recordChange(profile, "two_factor.restarted", "restarted")
  redirect("/configurar-2fa")
}
