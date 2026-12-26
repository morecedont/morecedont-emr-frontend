import "server-only"
import { betterAuth } from "better-auth"
import { prismaAdapter } from "better-auth/adapters/prisma"
import { nextCookies } from "better-auth/next-js"
import { APIError, createAuthMiddleware } from "better-auth/api"
import { emailOTP, twoFactor } from "better-auth/plugins"
import { after } from "next/server"
import bcrypt from "bcryptjs"
import { prisma } from "@/lib/prisma"
import { SESSION_IDLE_SECONDS, SESSION_REFRESH_SECONDS, TRUSTED_DEVICE_SECONDS } from "@/lib/session-rules"
import {
  sendExistingAccountEmail,
  sendPasswordResetEmail,
  sendVerificationCodeEmail,
} from "@/lib/resend"

// Mismo costo que usa Supabase Auth. Las contraseñas se guardan con bcrypt para
// que las cuentas migradas desde auth.users entren con su contraseña de siempre
// (Better Auth usa scrypt por defecto).
const BCRYPT_COST = 10

/**
 * Origen de los links de los correos (recuperación, bienvenida, 2FA). Sale siempre
 * de la configuración, nunca del header Host del pedido: con Host, alguien podría
 * hacer que el link de recuperación apunte a otro dominio. En producción, si falta
 * NEXT_PUBLIC_SITE_URL (o BETTER_AUTH_URL), falla en vez de inventar uno: el correo
 * no sale y queda el error en el log.
 */
export function siteUrl(): string {
  const configured = (process.env.NEXT_PUBLIC_SITE_URL || process.env.BETTER_AUTH_URL || "").trim()
  if (!configured) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Falta NEXT_PUBLIC_SITE_URL: los links de los correos no tienen a dónde apuntar")
    }
    return "http://localhost:3000"
  }
  const url = new URL(configured)
  if (process.env.NODE_ENV === "production" && url.protocol !== "https:" && url.hostname !== "localhost") {
    throw new Error("NEXT_PUBLIC_SITE_URL tiene que ser https en producción")
  }
  return url.origin
}

// Los mails salen con after(): la respuesta no espera a Resend. Así tarda lo mismo
// exista o no la cuenta (no se puede saber qué correos están registrados midiendo
// el tiempo), y un fallo de Resend no rompe el flujo.
function sendLater(label: string, send: () => Promise<void>) {
  after(async () => {
    try {
      await send()
    } catch (err) {
      console.error(`${label}:`, err)
    }
  })
}

export const auth = betterAuth({
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  emailAndPassword: {
    enabled: true,
    minPasswordLength: 8,
    // bcrypt usa solo los primeros 72 bytes: más largo daría una falsa sensación de seguridad.
    maxPasswordLength: 72,
    password: {
      hash: (password) => bcrypt.hash(password, BCRYPT_COST),
      verify: ({ hash, password }) => bcrypt.compare(password, hash),
    },
    // Sin el correo confirmado no se puede iniciar sesión. Además, con esto el
    // registro responde igual exista o no el correo (ver signUp).
    requireEmailVerification: true,
    // Los links apuntan a páginas propias con un botón: el token se consume con
    // una Server Action (POST), no al abrir el link, así los antivirus de correo
    // que abren links no lo gastan.
    sendResetPassword: async ({ user, token }) => {
      const url = `${siteUrl()}/reset-password?token=${encodeURIComponent(token)}`
      sendLater("sendResetPassword", () => sendPasswordResetEmail({ to: user.email, name: user.name, url }))
    },
    resetPasswordTokenExpiresIn: 60 * 60,
    // Al cambiar la contraseña se cierran todas las sesiones abiertas.
    revokeSessionsOnPasswordReset: true,
    onExistingUserSignUp: async ({ user }) => {
      sendLater("onExistingUserSignUp", () =>
        sendExistingAccountEmail({
          to: user.email,
          name: user.name,
          loginUrl: `${siteUrl()}/login`,
          resetUrl: `${siteUrl()}/forgot-password`,
        })
      )
    },
  },
  emailVerification: {
    // El envío lo hace el plugin emailOTP (overrideDefaultEmailVerification): en
    // vez de un link, llega un código de 6 dígitos que se escribe en /register/verify.
    sendOnSignUp: true,
    // Si intenta entrar sin haber confirmado, se le manda un código nuevo.
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
  },
  // La sesión se cierra después de 1 hora sin uso: cada pedido renueva la hora
  // (como mucho una escritura cada 5 minutos). La renovación de la cookie la hace
  // proxy.ts en cada navegación y action; además, ninguna sesión dura más de 12
  // horas desde el login (isPastMaxAge en proxy.ts y en getSession()).
  session: {
    expiresIn: SESSION_IDLE_SECONDS,
    updateAge: SESSION_REFRESH_SECONDS,
  },
  advanced: {
    database: {
      // UUID como los ids de Supabase Auth: user.id === profiles.id.
      generateId: "uuid",
    },
  },
  hooks: {
    // Better Auth se usa solo desde el servidor (Server Actions, proxy, páginas):
    // no hay handler /api/auth. Si algún día se monta, ningún endpoint queda abierto
    // por accidente (alta sin perfil, login por código, etc.): hay que habilitar
    // a propósito los que se necesiten. Las llamadas internas (auth.api.*) no
    // traen ctx.request; las HTTP sí.
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.request) {
        throw new APIError("FORBIDDEN", { message: "Not available" })
      }
    }),
  },
  // nextCookies tiene que ir último: escribe las cookies de sesión cuando
  // auth.api.* se llama desde una Server Action.
  plugins: [
    emailOTP({
      overrideDefaultEmailVerification: true,
      otpLength: 6,
      expiresIn: 10 * 60,
      // Tres intentos por código; después hay que pedir uno nuevo.
      allowedAttempts: 3,
      storeOTP: "hashed",
      // Solo se usa para confirmar el correo. El login y la recuperación siguen
      // siendo con contraseña y link (no hay handler HTTP para los otros tipos).
      disableSignUp: true,
      sendVerificationOTP: async ({ email, otp, type }) => {
        if (type !== "email-verification") return
        sendLater("sendVerificationOTP", () => sendVerificationCodeEmail({ to: email, code: otp }))
      },
    }),
    // 2FA obligatorio para todas las cuentas activas (decidido el 2026-12-01): app
    // de autenticación (TOTP) y 10 códigos de respaldo. La exigencia está en
    // proxy.ts y en requireActiveProfile(); las pantallas en /configurar-2fa,
    // /login/verify y la tarjeta de /perfil. El secreto y los códigos se guardan
    // cifrados con BETTER_AUTH_SECRET.
    twoFactor({
      issuer: "Morecedont",
      backupCodeOptions: { amount: 10 },
      // "Confiar en este dispositivo": 7 días sin pedir el código (la contraseña
      // se pide siempre). El default de Better Auth es 30.
      trustDeviceMaxAge: TRUSTED_DEVICE_SECONDS,
      // Login: 5 intentos por desafío; 10 fallos seguidos bloquean la cuenta 15 min.
      accountLockout: { maxFailedAttempts: 10, durationSeconds: 15 * 60 },
    }),
    nextCookies(),
  ],
})
