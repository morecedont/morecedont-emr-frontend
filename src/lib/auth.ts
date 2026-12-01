import "server-only"
import { betterAuth } from "better-auth"
import { prismaAdapter } from "better-auth/adapters/prisma"
import { nextCookies } from "better-auth/next-js"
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
  // nextCookies tiene que ir último: escribe las cookies de sesión cuando
  // auth.api.* se llama desde una Server Action.
  plugins: [nextCookies()],
})
