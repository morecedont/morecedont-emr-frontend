import "server-only"
import { betterAuth } from "better-auth"
import { prismaAdapter } from "better-auth/adapters/prisma"
import { nextCookies } from "better-auth/next-js"
import { APIError, createAuthMiddleware } from "better-auth/api"
import { after } from "next/server"
import bcrypt from "bcryptjs"
import { prisma } from "@/lib/prisma"
import {
  sendExistingAccountEmail,
  sendPasswordResetEmail,
  sendVerificationEmail,
} from "@/lib/resend"

// Mismo costo que usa Supabase Auth. Las contraseñas se guardan con bcrypt para
// que las cuentas migradas desde auth.users entren con su contraseña de siempre
// (Better Auth usa scrypt por defecto).
const BCRYPT_COST = 10

function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL ?? process.env.BETTER_AUTH_URL ?? "http://localhost:3000").replace(/\/$/, "")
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
    sendOnSignUp: true,
    // Si intenta entrar sin haber confirmado, se le manda un link nuevo.
    sendOnSignIn: true,
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60 * 24,
    sendVerificationEmail: async ({ user, token }) => {
      const url = `${siteUrl()}/verify-email?token=${encodeURIComponent(token)}`
      sendLater("sendVerificationEmail", () => sendVerificationEmail({ to: user.email, name: user.name, url }))
    },
  },
  advanced: {
    database: {
      // UUID como los ids de Supabase Auth: user.id === profiles.id.
      generateId: "uuid",
    },
  },
  hooks: {
    // El alta de cuentas solo pasa por la Server Action signUp, que crea el perfil
    // en "pending" para que lo apruebe un admin. Si algún día se monta el handler
    // HTTP de Better Auth (/api/auth/*), /sign-up/email no tiene que quedar abierto.
    // Las llamadas internas (auth.api.*) no traen ctx.request; las HTTP sí.
    before: createAuthMiddleware(async (ctx) => {
      if (ctx.path === "/sign-up/email" && ctx.request) {
        throw new APIError("FORBIDDEN", { message: "Sign up is not available" })
      }
    }),
  },
  // nextCookies tiene que ir último: escribe las cookies de sesión cuando
  // auth.api.* se llama desde una Server Action.
  plugins: [nextCookies()],
})
