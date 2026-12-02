"use server"

import { redirect } from "next/navigation"
import { headers } from "next/headers"
import { isAPIError } from "better-auth/api"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"

function apiErrorCode(err: unknown): string | undefined {
  return isAPIError(err) ? (err.body as { code?: string } | undefined)?.code : undefined
}

export async function signIn(email: string, password: string) {
  let userId: string
  try {
    // nextCookies() (en lib/auth.ts) escribe la cookie de sesión.
    const result = await auth.api.signInEmail({
      body: { email: email.trim(), password },
      headers: await headers(),
    })
    userId = result.user.id
  } catch (err) {
    if (apiErrorCode(err) === "EMAIL_NOT_VERIFIED") {
      // Solo llega acá con la contraseña correcta. Better Auth ya mandó un link nuevo.
      return {
        error: "Confirma tu correo para entrar. Te enviamos un enlace nuevo; revisa tu bandeja de entrada.",
      }
    }
    if (isAPIError(err)) {
      // Mismo mensaje exista o no el email, para no revelar cuentas.
      return { error: "Correo o contraseña incorrectos" }
    }
    console.error("signIn:", err)
    return { error: "No se pudo iniciar sesión. Intenta de nuevo." }
  }

  const profile = await prisma.profiles.findUnique({
    where: { id: userId },
    select: { status: true },
  })

  if (profile?.status === "pending") redirect("/register/pending")
  if (profile?.status === "rejected") redirect("/register/rejected")

  redirect("/dashboard")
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
  if (!data.phone?.trim()) return "El teléfono es requerido."
  if (!data.password || data.password.length < 8) return "La contraseña debe tener al menos 8 caracteres."
  if (data.password.length > 72) return "La contraseña puede tener hasta 72 caracteres."
  if (!data.licenseNumber?.trim() || data.licenseNumber.trim().length < 4) {
    return "El número de licencia debe tener al menos 4 caracteres."
  }
  if (!data.specialty?.trim()) return "Selecciona una especialidad."
  return null
}

/**
 * Registro de doctor: crea la cuenta con Better Auth y el perfil en "pending".
 * La persona confirma el correo con el link que le llega y después un admin
 * aprueba la cuenta en /solicitudes. Es la única vía de alta: el endpoint HTTP
 * de sign-up está bloqueado (lib/auth.ts).
 *
 * Responde igual exista o no el correo: con requireEmailVerification, Better Auth
 * devuelve un usuario ficticio si ya existe (y le avisa al dueño por mail).
 */
export async function signUp(data: SignUpData) {
  const invalid = validateSignUp(data)
  if (invalid) return { error: invalid }

  const email = data.email.trim().toLowerCase()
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

  // Si el correo ya existía, el id es ficticio y no hay fila: misma respuesta.
  const created = await prisma.user.findUnique({ where: { id: userId }, select: { id: true } })
  if (created) {
    try {
      await prisma.profiles.create({
        data: {
          id: userId,
          full_name: data.fullName.trim(),
          email,
          phone: data.phone.trim() || null,
          license_number: data.licenseNumber.trim(),
          specialty: data.specialty.trim(),
          role: "doctor",
          status: "pending",
        },
      })
    } catch (err) {
      console.error("signUp profile:", err)
      // Sin perfil la cuenta quedaría a medias: se borra (cascade a sesión y cuenta)
      // para que la persona pueda volver a registrarse con el mismo correo.
      await prisma.user.delete({ where: { id: userId } }).catch((e) => {
        console.error("signUp cleanup:", e)
      })
      return { error: "No se pudo crear la cuenta. Intenta de nuevo." }
    }
  }

  redirect("/register/check-email")
}

/**
 * Confirma el correo con el token del link. Inicia sesión (autoSignInAfterVerification)
 * y el proxy manda a la persona a la pantalla que corresponde a su estado.
 */
export async function verifyEmail(token: string): Promise<{ error?: string }> {
  if (!token) return { error: "El enlace no es válido. Inicia sesión y te enviaremos uno nuevo." }
  try {
    await auth.api.verifyEmail({ query: { token }, headers: await headers() })
  } catch (err) {
    const code = apiErrorCode(err)
    if (code === "TOKEN_EXPIRED") {
      return { error: "El enlace venció. Inicia sesión y te enviaremos uno nuevo." }
    }
    if (!isAPIError(err)) console.error("verifyEmail:", err)
    return { error: "El enlace no es válido. Inicia sesión y te enviaremos uno nuevo." }
  }
  redirect("/register/pending")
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
  if (trimmed) {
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

  try {
    await auth.api.resetPassword({ body: { newPassword: password, token } })
  } catch (err) {
    if (!isAPIError(err)) console.error("resetPassword:", err)
    return { error: "El enlace expiró o no es válido. Solicita uno nuevo." }
  }

  redirect("/login?reset=ok")
}
