import { NextRequest, NextResponse } from "next/server"
import { getSessionCookie } from "better-auth/cookies"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import {
  SESSION_IDLE_SECONDS,
  isPastMaxAge,
  loginUrlWithNext,
  needsIdleRefresh,
} from "@/lib/session-rules"

// Nombre de la cookie de sesión de Better Auth ("__Secure-" delante en https).
function sessionCookieName(request: NextRequest): string | null {
  return request.cookies.getAll().find((c) => c.name.endsWith("better-auth.session_token"))?.name ?? null
}

// La cookie con los mismos atributos que le pone Better Auth.
function writeSessionCookie(response: NextResponse, name: string, value: string, maxAge: number) {
  response.cookies.set(name, value, {
    httpOnly: true,
    secure: name.startsWith("__Secure-"),
    sameSite: "lax",
    path: "/",
    maxAge,
  })
}

// Proxy de Next 16 (antes middleware): corre en Node, así que puede leer la
// sesión de Better Auth y el perfil con Prisma. Es un filtro de navegación;
// la autorización real la hacen requireActiveProfile() y cada Server Action.
export async function proxy(request: NextRequest): Promise<NextResponse> {
  const next = NextResponse.next()
  const cookieName = sessionCookieName(request)

  // Sin cookie de sesión no hace falta ir a la base.
  let session = getSessionCookie(request)
    ? await auth.api.getSession({ headers: request.headers, query: { disableRefresh: true } })
    : null

  // Ninguna sesión dura más de 12 horas desde el login, aunque se use sin parar.
  if (session && isPastMaxAge(session.session.createdAt)) {
    await prisma.session.deleteMany({ where: { id: session.session.id } })
    session = null
  }

  // Cierre por 1 hora sin uso: cada navegación o action renueva la hora, como
  // mucho una vez cada 5 minutos (en la base y en la cookie). Se hace aquí y no
  // en Better Auth porque en las páginas (RSC) no se pueden escribir cookies.
  let refreshedCookie: string | null = null
  if (session && cookieName && needsIdleRefresh(session.session.updatedAt)) {
    const renewed = await prisma.session.updateMany({
      where: { id: session.session.id },
      data: { expiresAt: new Date(Date.now() + SESSION_IDLE_SECONDS * 1000), updatedAt: new Date() },
    })
    if (renewed.count === 1) refreshedCookie = request.cookies.get(cookieName)?.value ?? null
  }

  const response = await decide(request, next, session)

  if (cookieName && !session) {
    // Cookie vencida, revocada o de más de 12 horas: se borra para no volver a buscarla.
    writeSessionCookie(response, cookieName, "", 0)
  } else if (cookieName && refreshedCookie) {
    writeSessionCookie(response, cookieName, refreshedCookie, SESSION_IDLE_SECONDS)
  }
  return response
}

type ProxySession = Awaited<ReturnType<typeof auth.api.getSession>>

async function decide(request: NextRequest, next: NextResponse, session: ProxySession): Promise<NextResponse> {
  const userId = session?.user.id ?? null

  const { pathname } = request.nextUrl

  const isHomePage = pathname === "/"
  const isLoginPage = pathname === "/login"
  const isRegisterPage = pathname === "/register"
  const isPendingPage = pathname.startsWith("/register/pending")
  const isRejectedPage = pathname.startsWith("/register/rejected")
  // Recuperación de contraseña y confirmación del correo (accesibles sin sesión).
  const isAccountEmailFlow =
    pathname === "/forgot-password" ||
    pathname === "/reset-password" ||
    pathname === "/register/verify" ||
    // Segundo paso del login: todavía no hay sesión, solo la cookie del desafío 2FA.
    pathname === "/login/verify"

  // Unauthenticated: allow only truly public pages
  if (!userId) {
    if (
      !isHomePage &&
      !isLoginPage &&
      !isRegisterPage &&
      !isAccountEmailFlow
    ) {
      // /register/pending and /register/rejected require an active session.
      // Al entrar de nuevo vuelve a la página donde estaba (solo rutas internas).
      return NextResponse.redirect(
        new URL(loginUrlWithNext(`${pathname}${request.nextUrl.search}`), request.nextUrl)
      )
    }
    return next
  }

  // Authenticated: check profile status
  const profile = await prisma.profiles.findUnique({
    where: { id: userId },
    select: { status: true },
  })

  const status = profile?.status ?? "pending"

  if (status === "pending") {
    if (!isPendingPage) {
      return NextResponse.redirect(new URL("/register/pending", request.nextUrl))
    }
    return next
  }

  // Cuenta suspendida por un admin: solo ve /cuenta-suspendida (ver suspendDoctor).
  if (status === "suspended") {
    if (pathname !== "/cuenta-suspendida") {
      return NextResponse.redirect(new URL("/cuenta-suspendida", request.nextUrl))
    }
    return next
  }

  if (status === "rejected") {
    if (!isRejectedPage) {
      return NextResponse.redirect(new URL("/register/rejected", request.nextUrl))
    }
    return next
  }

  // Cuenta activa sin 2FA: lo único que puede hacer es configurarlo (la landing
  // sigue visible). requireActiveProfile() devuelve null mientras tanto, así que
  // las actions y las páginas del dashboard tampoco responden.
  const isTwoFactorSetup = pathname === "/configurar-2fa"
  if (!session?.user.twoFactorEnabled) {
    if (!isTwoFactorSetup && !isHomePage) {
      return NextResponse.redirect(new URL("/configurar-2fa", request.nextUrl))
    }
    return next
  }

  // Active user: redirect away from all auth/status pages
  if (pathname === "/login/verify" || isLoginPage || isRegisterPage || isPendingPage || isRejectedPage) {
    return NextResponse.redirect(new URL("/dashboard", request.nextUrl))
  }

  return next
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
}
