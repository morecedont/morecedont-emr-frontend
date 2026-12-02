"use server"

import { redirect } from "next/navigation"
import { headers } from "next/headers"
import { isAPIError } from "better-auth/api"
import { createClient } from "@/lib/supabase/server"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"

async function getOrigin(): Promise<string> {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL
  const h = await headers()
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000"
  const proto = h.get("x-forwarded-proto") ?? "http"
  return `${proto}://${host}`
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
 * La cuenta no entra al dashboard hasta que un admin la aprueba en /solicitudes.
 * Es la única vía de alta: el endpoint HTTP de sign-up está bloqueado (lib/auth.ts).
 */
export async function signUp(data: SignUpData) {
  const invalid = validateSignUp(data)
  if (invalid) return { error: invalid }

  const email = data.email.trim().toLowerCase()
  let userId: string
  try {
    // Deja la sesión iniciada (nextCookies), para mostrar /register/pending.
    const result = await auth.api.signUpEmail({
      body: { name: data.fullName.trim(), email, password: data.password },
      headers: await headers(),
    })
    userId = result.user.id
  } catch (err) {
    if (isAPIError(err)) {
      const code = (err.body as { code?: string } | undefined)?.code
      if (code === "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL" || code === "USER_ALREADY_EXISTS") {
        return {
          error: "No pudimos crear la cuenta con ese correo. Si ya tienes una, inicia sesión o recupera tu contraseña.",
        }
      }
      if (code === "INVALID_EMAIL") return { error: "Ingresa un correo válido." }
      if (code === "PASSWORD_TOO_SHORT") return { error: "La contraseña debe tener al menos 8 caracteres." }
      if (code === "PASSWORD_TOO_LONG") return { error: "La contraseña puede tener hasta 72 caracteres." }
    }
    console.error("signUp:", err)
    return { error: "No se pudo crear la cuenta. Intenta de nuevo." }
  }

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
 * Envía el email de recuperación. Respuesta neutra siempre: no revela
 * si el email está o no registrado (evita enumeración de usuarios).
 */
export async function requestPasswordReset(
  email: string
): Promise<{ ok: true }> {
  const trimmed = email.trim()
  if (trimmed) {
    try {
      const supabase = await createClient()
      const origin = await getOrigin()
      await supabase.auth.resetPasswordForEmail(trimmed, {
        redirectTo: `${origin}/auth/confirm`,
      })
    } catch (err) {
      // No propagamos: la respuesta debe ser indistinguible.
      console.error("requestPasswordReset:", err)
    }
  }
  return { ok: true }
}

/**
 * Establece la nueva contraseña. Requiere una sesión de recovery activa
 * (la deja el route handler /auth/confirm tras validar el token del email).
 */
export async function updatePassword(
  password: string
): Promise<{ error?: string }> {
  if (!password || password.length < 8) {
    return { error: "La contraseña debe tener al menos 8 caracteres" }
  }

  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) {
    return {
      error: "El enlace expiró o no es válido. Solicitá uno nuevo.",
    }
  }

  const { error } = await supabase.auth.updateUser({ password })
  if (error) {
    return { error: error.message }
  }

  redirect("/dashboard")
}
