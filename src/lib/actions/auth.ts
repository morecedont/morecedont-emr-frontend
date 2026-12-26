"use server"

import { promises as dns } from "node:dns"
import { redirect } from "next/navigation"
import { cookies, headers } from "next/headers"
import { isAPIError } from "better-auth/api"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { Prisma } from "@prisma/client"
import { audit, enforceRateLimit } from "@/lib/audit"
import { alertAdmins } from "@/lib/security-alerts"
import {
  WINDOW_15_MIN,
  WINDOW_1_HOUR,
  clientIp,
  consumeRateLimit,
  resetRateLimit,
  type RateLimitRule,
} from "@/lib/rate-limit"
import { safeNextPath } from "@/lib/session-rules"
import { PHONE_TAKEN_MESSAGE, SPECIALTIES, isReservedTestEmail, isValidEmail, normalizePhone } from "@/lib/validation"

// Un código nuevo como mucho por minuto y por correo. La espera se cuenta en
// rate_limit y no mirando la tabla verification: signUp la marca exista o no el
// correo, así "reenviar código" responde igual en los dos casos (si mirara los
// códigos guardados, un correo con cuenta, que no recibe código, se delataría).
const RESEND_CODE_WAIT_SECONDS = 60
const RESEND_CODE_WAIT_MESSAGE = "Espera un minuto antes de pedir otro código."
function resendCodeWait(email: string): RateLimitRule {
  return { scope: "resend-code:wait", value: email, limit: 1, windowSeconds: RESEND_CODE_WAIT_SECONDS }
}

function apiErrorCode(err: unknown): string | undefined {
  return isAPIError(err) ? (err.body as { code?: string } | undefined)?.code : undefined
}

// ¿El error de Prisma es por un índice único sobre esa columna?
function isUniqueViolation(err: unknown, field: string): boolean {
  if (!(err instanceof Prisma.PrismaClientKnownRequestError) || err.code !== "P2002") return false
  const target = (err.meta as { target?: string[] | string } | undefined)?.target
  return Array.isArray(target) ? target.includes(field) : String(target ?? "").includes(field)
}

function verifyUrl(email: string): string {
  return `/register/verify?email=${encodeURIComponent(email)}`
}

// `next`: la página a la que vuelve después de entrar (la que pidió cuando se le
// cerró la sesión). safeNextPath descarta todo lo que no sea una ruta interna.
export async function signIn(email: string, password: string, next?: string) {
  const nextPath = safeNextPath(next)
  if (!email?.trim()) return { error: "Ingresa tu correo." }
  if (!isValidEmail(email)) return { error: "Ingresa un correo válido." }
  if (!password) return { error: "Ingresa tu contraseña." }

  const normalizedEmail = email.trim().toLowerCase()
  // Por correo (adivinar la contraseña de una cuenta) y por IP (probar muchas
  // cuentas). Un login correcto reinicia el contador del correo.
  const limited = await enforceRateLimit([
    { scope: "login:email", value: normalizedEmail, limit: 8, windowSeconds: WINDOW_15_MIN },
    { scope: "login:ip", value: await clientIp(), limit: 30, windowSeconds: WINDOW_15_MIN },
  ])
  if (limited) return { error: limited }

  let result: Awaited<ReturnType<typeof auth.api.signInEmail>>
  try {
    // nextCookies() (en lib/auth.ts) escribe la cookie de sesión.
    result = await auth.api.signInEmail({
      body: { email: normalizedEmail, password },
      headers: await headers(),
    })
  } catch (err) {
    if (apiErrorCode(err) === "EMAIL_NOT_VERIFIED") {
      // Solo llega aquí con la contraseña correcta. Better Auth ya mandó un código nuevo.
      await resetRateLimit("login:email", normalizedEmail)
      await consumeRateLimit([resendCodeWait(normalizedEmail)])
      redirect(verifyUrl(normalizedEmail))
    }
    if (isAPIError(err)) {
      // Mismo mensaje exista o no el email, para no revelar cuentas.
      return { error: "Correo o contraseña incorrectos" }
    }
    console.error("signIn:", err)
    return { error: "No se pudo iniciar sesión. Intenta de nuevo." }
  }

  await resetRateLimit("login:email", normalizedEmail)

  // Con 2FA activo no hay sesión todavía: Better Auth deja una cookie de desafío
  // (10 min) y el código se pide en /login/verify. Un dispositivo de confianza
  // entra directo.
  if ("twoFactorRedirect" in result && result.twoFactorRedirect) {
    redirect(nextPath ? `/login/verify?next=${encodeURIComponent(nextPath)}` : "/login/verify")
  }
  await redirectByStatus((result as { user: { id: string } }).user.id, nextPath)
}

// Después del login, cada cuenta va a la pantalla de su estado. Una activa sin 2FA
// va directo a /configurar-2fa: si fuera a /dashboard, el proxy mostraría la
// configuración con /dashboard en la barra, y al activar el 2FA Next recargaría
// /dashboard en vez de mostrar los códigos de respaldo.
async function redirectByStatus(userId: string, nextPath: string | null = null): Promise<never> {
  const [profile, user] = await Promise.all([
    prisma.profiles.findUnique({ where: { id: userId }, select: { status: true } }),
    prisma.user.findUnique({ where: { id: userId }, select: { twoFactorEnabled: true } }),
  ])
  if (profile?.status === "pending") redirect("/register/pending")
  if (profile?.status === "rejected") redirect("/register/rejected")
  if (profile?.status === "suspended") redirect("/cuenta-suspendida")
  if (profile?.status === "active" && !user?.twoFactorEnabled) redirect("/configurar-2fa")
  redirect(nextPath ?? "/dashboard")
}

/**
 * La cuenta del desafío 2FA en curso (cookie "better-auth.two_factor"), o null.
 * La cookie es "identificador.firma"; el identificador es aleatorio y solo sirve
 * para buscar su fila en verification, cuyo value es el id de la cuenta.
 */
async function twoFactorChallengeUserId(): Promise<string | null> {
  try {
    const raw = (await cookies()).getAll().find((c) => c.name.endsWith("better-auth.two_factor"))?.value
    if (!raw) return null
    const identifier = decodeURIComponent(raw).split(".")[0]
    if (!identifier.startsWith("2fa-")) return null
    const row = await prisma.verification.findFirst({ where: { identifier }, select: { value: true } })
    return row?.value ?? null
  } catch {
    return null
  }
}

/**
 * Segundo paso del login: el código de 6 dígitos de la app de autenticación o un
 * código de respaldo (se gasta al usarlo). Better Auth limita los intentos: 5 por
 * desafío y, con 10 fallos seguidos, bloquea la cuenta 15 minutos.
 */
export async function verifyTwoFactorLogin(input: {
  code: string
  method: "totp" | "backup"
  trustDevice: boolean
  /** La página a la que vuelve después de entrar (ver signIn). */
  next?: string
}): Promise<{ error?: string; expired?: boolean }> {
  // Sin espacios: hay apps que muestran el código como "123 456".
  const code = input.code?.replace(/\s/g, "") ?? ""
  const trustDevice = input.trustDevice === true
  if (input.method === "totp" && !/^\d{6}$/.test(code)) {
    return { error: "El código tiene 6 dígitos." }
  }
  if (input.method === "backup" && !/^[A-Za-z0-9]{5}-?[A-Za-z0-9]{5}$/.test(code)) {
    return { error: "Escribe el código de respaldo completo, por ejemplo abcde-12345." }
  }
  const limited = await enforceRateLimit([
    { scope: "two-factor-login:ip", value: await clientIp(), limit: 20, windowSeconds: WINDOW_15_MIN },
  ])
  if (limited) return { error: limited }

  let userId: string
  try {
    const result =
      input.method === "totp"
        ? await auth.api.verifyTOTP({
            body: { code, trustDevice },
            headers: await headers(),
          })
        : await auth.api.verifyBackupCode({
            // Better Auth los guarda con guion (abcde-12345).
            body: { code: code.includes("-") ? code : `${code.slice(0, 5)}-${code.slice(5)}`, trustDevice },
            headers: await headers(),
          })
    userId = result.user.id
  } catch (err) {
    const errCode = apiErrorCode(err)
    if (errCode === "INVALID_TWO_FACTOR_COOKIE") {
      return { expired: true, error: "Pasaron más de 10 minutos. Vuelve a iniciar sesión." }
    }
    if (errCode === "TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE") {
      return { expired: true, error: "Demasiados intentos. Vuelve a iniciar sesión." }
    }
    if (errCode === "ACCOUNT_TEMPORARILY_LOCKED") {
      const lockedUserId = await twoFactorChallengeUserId()
      await audit({ action: "two_factor.locked", targetId: lockedUserId })
      // Alguien tiene la contraseña: aviso a los admins (uno por cuenta cada hora).
      if (lockedUserId) await alertAdmins({ kind: "two_factor_locked", userId: lockedUserId })
      return { error: "Demasiados códigos incorrectos. Espera 15 minutos e intenta de nuevo." }
    }
    if (!isAPIError(err)) {
      console.error("verifyTwoFactorLogin:", err)
      return { error: "No se pudo verificar el código. Intenta de nuevo." }
    }
    return { error: "El código no es correcto." }
  }
  await redirectByStatus(userId, safeNextPath(input.next))
  return {}
}

export type SignUpData = {
  fullName: string
  email: string
  phone: string
  password: string
  licenseNumber: string
  specialty: string
}

function validateSignUp(data: SignUpData): string | null {
  if (!data.fullName?.trim()) return "El nombre completo es requerido."
  if (!data.email?.trim()) return "El correo es requerido."
  if (!isValidEmail(data.email)) return "Ingresa un correo válido."
  if (!data.phone?.trim()) return "El teléfono es requerido."
  if (!normalizePhone(data.phone)) {
    return "Revisa el número de teléfono: escribe el número completo, por ejemplo 412 123 4567."
  }
  if (!data.password || data.password.length < 8) return "La contraseña debe tener al menos 8 caracteres."
  if (data.password.length > 72) return "La contraseña puede tener hasta 72 caracteres."
  if (!data.licenseNumber?.trim() || data.licenseNumber.trim().length < 4) {
    return "El número de licencia debe tener al menos 4 caracteres."
  }
  if (!(SPECIALTIES as readonly string[]).includes(data.specialty)) return "Selecciona una especialidad."
  return null
}

/**
 * ¿El dominio del correo puede recibir mails? Busca registros MX (o A, que según
 * el estándar también sirve). Si el DNS no contesta a tiempo no se bloquea el
 * registro: el código por email es la prueba de verdad de que el correo existe.
 */
async function emailDomainAcceptsMail(email: string): Promise<boolean> {
  if (process.env.NODE_ENV !== "production" && isReservedTestEmail(email)) return true
  const domain = email.split("@")[1]
  const timeout = new Promise<"timeout">((resolve) => setTimeout(() => resolve("timeout"), 3000))
  const lookup = (async () => {
    try {
      const mx = await dns.resolveMx(domain)
      if (mx.some((r) => r.exchange && r.exchange !== ".")) return true
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code
      if (code !== "ENODATA" && code !== "ENOTFOUND") return true
    }
    try {
      return (await dns.resolve4(domain)).length > 0
    } catch {
      return false
    }
  })()
  const result = await Promise.race([lookup, timeout])
  return result === "timeout" ? true : result
}

/**
 * Registro de doctor: crea la cuenta con Better Auth y el perfil en "pending".
 * Llega un código de 6 dígitos al correo, que se escribe en /register/verify;
 * después un admin aprueba la cuenta en /solicitudes. Es la única vía de alta:
 * Better Auth no tiene handler HTTP (lib/auth.ts).
 *
 * Responde igual exista o no el correo: con requireEmailVerification, Better Auth
 * devuelve un usuario ficticio si ya existe (y le avisa al dueño por mail).
 */
export async function signUp(data: SignUpData) {
  const invalid = validateSignUp(data)
  if (invalid) return { error: invalid }

  const limited = await enforceRateLimit([
    { scope: "signup:ip", value: await clientIp(), limit: 5, windowSeconds: WINDOW_1_HOUR },
  ])
  if (limited) return { error: limited }

  const email = data.email.trim().toLowerCase()
  if (!(await emailDomainAcceptsMail(email))) {
    return { error: "Ese correo no puede recibir mensajes. Revisa que esté bien escrito." }
  }

  // Un teléfono por cuenta (índice único profiles_phone_key). Se revisa antes de
  // crear la cuenta para no crearla y borrarla; el índice cubre la carrera.
  const phone = normalizePhone(data.phone)!
  const phoneTaken = await prisma.profiles.findUnique({ where: { phone }, select: { id: true } })
  if (phoneTaken) return { error: PHONE_TAKEN_MESSAGE }

  let userId: string
  try {
    const result = await auth.api.signUpEmail({
      body: { name: data.fullName.trim(), email, password: data.password },
      headers: await headers(),
    })
    userId = result.user.id
  } catch (err) {
    const code = apiErrorCode(err)
    if (code === "INVALID_EMAIL") return { error: "Ingresa un correo válido." }
    if (code === "PASSWORD_TOO_SHORT") return { error: "La contraseña debe tener al menos 8 caracteres." }
    if (code === "PASSWORD_TOO_LONG") return { error: "La contraseña puede tener hasta 72 caracteres." }
    console.error("signUp:", err)
    return { error: "No se pudo crear la cuenta. Intenta de nuevo." }
  }
  // Empieza la espera para reenviar el código, con cuenta nueva o ya existente.
  await consumeRateLimit([resendCodeWait(email)])

  // Si el correo ya existía, el id es ficticio y no hay fila: misma respuesta.
  const created = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } })
  if (created) {
    try {
      await prisma.profiles.create({
        data: {
          id: userId,
          full_name: data.fullName.trim(),
          email,
          phone,
          license_number: data.licenseNumber.trim(),
          specialty: data.specialty,
          role: "doctor",
          status: "pending",
        },
      })
    } catch (err) {
      const phoneConflict = isUniqueViolation(err, "phone")
      if (!phoneConflict) console.error("signUp profile:", err)
      // Sin perfil la cuenta quedaría a medias: se borra (cascade a sesión y cuenta)
      // para que la persona pueda volver a registrarse con el mismo correo.
      await prisma.user.delete({ where: { id: userId } }).catch((e) => {
        console.error("signUp cleanup:", e)
      })
      return { error: phoneConflict ? PHONE_TAKEN_MESSAGE : "No se pudo crear la cuenta. Intenta de nuevo." }
    }
  }

  redirect(verifyUrl(email))
}

/**
 * Confirma el correo con el código de 6 dígitos. Inicia sesión
 * (autoSignInAfterVerification) y lleva a /register/pending.
 */
export async function verifyEmailCode(
  email: string,
  code: string
): Promise<{ error?: string }> {
  const normalizedEmail = email?.trim().toLowerCase() ?? ""
  const otp = code?.replace(/\s/g, "") ?? ""
  if (!isValidEmail(normalizedEmail)) {
    return { error: "Inicia sesión para recibir un código nuevo." }
  }
  if (!/^\d{6}$/.test(otp)) return { error: "El código tiene 6 dígitos." }
  const limited = await enforceRateLimit([
    { scope: "verify-email:email", value: normalizedEmail, limit: 10, windowSeconds: WINDOW_15_MIN },
    { scope: "verify-email:ip", value: await clientIp(), limit: 20, windowSeconds: WINDOW_15_MIN },
  ])
  if (limited) return { error: limited }

  try {
    await auth.api.verifyEmailOTP({ body: { email: normalizedEmail, otp }, headers: await headers() })
  } catch (err) {
    if (!isAPIError(err)) {
      console.error("verifyEmailCode:", err)
      return { error: "No se pudo verificar el código. Intenta de nuevo." }
    }
    // Un solo mensaje para código incorrecto, vencido o con demasiados intentos:
    // "venció" o "demasiados intentos" solo salen si hay un código guardado, y
    // eso delataría que el correo tiene una cuenta sin confirmar.
    return { error: "El código no es correcto o ya venció. Si no te funciona, pide uno nuevo." }
  }
  redirect("/register/pending")
}

/**
 * Manda un código nuevo. Respuesta neutra (no dice si el correo está registrado)
 * y como mucho uno por minuto por correo.
 */
export async function resendVerificationCode(
  email: string
): Promise<{ error?: string }> {
  const normalizedEmail = email?.trim().toLowerCase() ?? ""
  if (!isValidEmail(normalizedEmail)) return {}
  const limited = await enforceRateLimit([
    { scope: "resend-code:email", value: normalizedEmail, limit: 5, windowSeconds: WINDOW_1_HOUR },
    { scope: "resend-code:ip", value: await clientIp(), limit: 10, windowSeconds: WINDOW_1_HOUR },
  ])
  if (limited) return { error: limited }

  const wait = await consumeRateLimit([resendCodeWait(normalizedEmail)])
  if (wait.limited) return { error: RESEND_CODE_WAIT_MESSAGE }

  // A una cuenta ya verificada no se le manda código: no le sirve y la confunde.
  // La respuesta es la misma, así que no delata si el correo tiene cuenta.
  const verified = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { emailVerified: true },
  })
  if (verified?.emailVerified) return {}

  try {
    await auth.api.sendVerificationOTP({ body: { email: normalizedEmail, type: "email-verification" } })
  } catch (err) {
    console.error("resendVerificationCode:", err)
  }
  return {}
}

export async function signOut() {
  try {
    await auth.api.signOut({ headers: await headers() })
  } catch (err) {
    console.error("signOut:", err)
  }
  redirect("/")
}

/**
 * Envía el email de recuperación. Respuesta neutra siempre: no revela si el
 * correo está registrado. El tiempo de respuesta tampoco (el mail sale con after()).
 */
export async function requestPasswordReset(
  email: string
): Promise<{ ok: true }> {
  const trimmed = email?.trim().toLowerCase()
  // Pasado el límite no sale el mail, pero la respuesta es la misma.
  const limited = trimmed
    ? await enforceRateLimit([
        { scope: "password-reset:email", value: trimmed, limit: 3, windowSeconds: WINDOW_1_HOUR },
        { scope: "password-reset:ip", value: await clientIp(), limit: 10, windowSeconds: WINDOW_1_HOUR },
      ])
    : null
  if (trimmed && !limited) {
    try {
      await auth.api.requestPasswordReset({ body: { email: trimmed } })
    } catch (err) {
      // No propagamos: la respuesta debe ser indistinguible.
      console.error("requestPasswordReset:", err)
    }
  }
  return { ok: true }
}

/**
 * Guarda la contraseña nueva con el token del link de recuperación. El token
 * sirve una sola vez y vence en 1 hora; al cambiarla se cierran todas las sesiones.
 */
export async function resetPassword(
  token: string,
  password: string
): Promise<{ error?: string }> {
  if (!password || password.length < 8) {
    return { error: "La contraseña debe tener al menos 8 caracteres" }
  }
  if (password.length > 72) {
    return { error: "La contraseña puede tener hasta 72 caracteres" }
  }
  if (!token) {
    return { error: "El enlace expiró o no es válido. Solicita uno nuevo." }
  }
  const limited = await enforceRateLimit([
    { scope: "password-reset-confirm:ip", value: await clientIp(), limit: 10, windowSeconds: WINDOW_15_MIN },
  ])
  if (limited) return { error: limited }

  // De quién es el token, para el registro (Better Auth lo guarda así).
  const owner = await prisma.verification.findFirst({
    where: { identifier: `reset-password:${token}` },
    select: { value: true },
  })

  try {
    await auth.api.resetPassword({ body: { newPassword: password, token } })
  } catch (err) {
    if (!isAPIError(err)) console.error("resetPassword:", err)
    return { error: "El enlace expiró o no es válido. Solicita uno nuevo." }
  }
  await audit({ action: "password.reset", actorId: owner?.value, targetId: owner?.value })

  redirect("/login?reset=ok")
}
