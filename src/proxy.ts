import { NextRequest, NextResponse } from "next/server"
import { getSessionCookie } from "better-auth/cookies"
import { auth } from "@/lib/auth"
import { prisma } from "@/lib/prisma"

// Proxy de Next 16 (antes middleware): corre en Node, así que puede leer la
// sesión de Better Auth y el perfil con Prisma. Es un filtro de navegación;
// la autorización real la hacen requireActiveProfile() y cada Server Action.
export async function proxy(request: NextRequest) {
  const next = NextResponse.next()

  // Sin cookie de sesión no hace falta ir a la base.
  const session = getSessionCookie(request)
    ? await auth.api.getSession({ headers: request.headers })
    : null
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
      // /register/pending and /register/rejected require an active session
      return NextResponse.redirect(new URL("/login", request.nextUrl))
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
