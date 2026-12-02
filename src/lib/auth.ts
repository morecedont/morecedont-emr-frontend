import "server-only"
import { betterAuth } from "better-auth"
import { prismaAdapter } from "better-auth/adapters/prisma"
import { nextCookies } from "better-auth/next-js"
import { APIError, createAuthMiddleware } from "better-auth/api"
import bcrypt from "bcryptjs"
import { prisma } from "@/lib/prisma"

// Mismo costo que usa Supabase Auth. Las contraseñas se guardan con bcrypt para
// que las cuentas migradas desde auth.users entren con su contraseña de siempre
// (Better Auth usa scrypt por defecto).
const BCRYPT_COST = 10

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
