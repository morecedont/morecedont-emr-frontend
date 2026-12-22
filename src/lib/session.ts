import { cache } from "react"
import { cookies, headers } from "next/headers"
import { unstable_cache } from "next/cache"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { isPastMaxAge } from "@/lib/session-rules"

// Headers de la request con las cookies vigentes. Activar el 2FA o cambiar la
// contraseña renueva la sesión dentro de la Server Action: cookies() ya tiene la
// cookie nueva, pero headers() sigue con la que Better Auth acaba de invalidar.
// Sin esto, la página que Next vuelve a renderizar en la misma respuesta no ve
// sesión, manda a /login y se pierden los códigos de respaldo (o el navegador
// queda en un ciclo de navegación).
async function headersWithCurrentCookies(): Promise<Headers> {
  const result = new Headers(await headers())
  const cookie = (await cookies())
    .getAll()
    .filter((c) => c.value !== "")
    .map((c) => `${c.name}=${encodeURIComponent(c.value)}`)
    .join("; ")
  if (cookie) result.set("cookie", cookie)
  else result.delete("cookie")
  return result
}

// Sesión de Better Auth, validada contra la tabla session en cada request.
// React cache() la deduplica dentro de un mismo render. Una sesión de más de 12
// horas se borra y cuenta como ninguna, aunque se haya usado sin parar (proxy.ts
// hace lo mismo antes de llegar aquí; esto cubre cualquier camino que no pase por él).
export const getSession = cache(async () => {
  const session = await auth.api.getSession({ headers: await headersWithCurrentCookies() })
  if (session && isPastMaxAge(session.session.createdAt)) {
    await prisma.session.deleteMany({ where: { id: session.session.id } })
    return null
  }
  return session
})

// Id del usuario con sesión (cualquier status), o null. Para las pantallas
// públicas que cambian según haya sesión (landing, /register/rejected).
export const getSessionUserId = cache(async () => {
  const session = await getSession()
  return session?.user.id ?? null
})

const getUser = cache(async () => {
  const session = await getSession()
  return session?.user ?? null
})

// Prisma fetch cached 5 min per user ID across requests.
// Invalidate with updateTag(`profile-<id>`) when admin approves/rejects.
function fetchProfileFromDB(userId: string) {
  return unstable_cache(
    () => prisma.profiles.findUnique({ where: { id: userId } }),
    [`profile-${userId}`],
    { revalidate: 300, tags: [`profile-${userId}`] }
  )()
}

// Devuelve el perfil con cualquier status (pending, active, rejected).
// Solo para pantallas que tienen que ver cuentas no aprobadas (/register/pending).
export const getProfile = cache(async () => {
  const user = await getUser()
  if (!user) return null
  return fetchProfileFromDB(user.id)
})

// Perfil solo si la cuenta está aprobada y tiene el 2FA activo. Es el que usan
// las Server Actions, las páginas del dashboard y los route handlers: una cuenta
// pending o rejected, o una activa que todavía no configuró el 2FA, recibe null
// igual que alguien sin sesión, aunque llame a la action por POST.
export const requireActiveProfile = cache(async () => {
  const user = await getUser()
  if (!user?.twoFactorEnabled) return null
  const profile = await getProfile()
  if (!profile || profile.status !== "active") return null
  return profile
})

// Cuenta aprobada, tenga o no el 2FA. SOLO para las actions que lo configuran
// (lib/actions/two-factor.ts): es lo único que puede hacer una cuenta activa sin 2FA.
export const requireActiveProfileForTwoFactorSetup = cache(async () => {
  const profile = await getProfile()
  if (!profile || profile.status !== "active") return null
  return profile
})
