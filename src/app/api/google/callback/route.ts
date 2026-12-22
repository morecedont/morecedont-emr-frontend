// OAuth — callback. Google redirige acá con ?code&state.
// Identifica al doctor por la sesión, valida el state (CSRF) y guarda
// los tokens cifrados en doctor_google_tokens.

import { NextResponse } from "next/server"
import { cookies } from "next/headers"
import { requireActiveProfile } from "@/lib/session"
import {
  exchangeCode,
  verifyState,
  getGoogleEmail,
  grantedCalendarScope,
  STATE_COOKIE,
  STATE_COOKIE_PATH,
} from "@/lib/google/oauth"
import { encryptToken } from "@/lib/google/crypto"
import { prisma } from "@/lib/prisma"
import { syncPendingAppointments } from "@/lib/actions/appointments"

export async function GET(request: Request) {
  const url = new URL(request.url)
  const origin = url.origin
  const code = url.searchParams.get("code")
  const state = url.searchParams.get("state")
  const oauthError = url.searchParams.get("error")
  const cookieNonce = (await cookies()).get(STATE_COOKIE)?.value

  // Toda respuesta borra la cookie del nonce: cada state sirve una sola vez.
  const redirect = (path: string) => {
    const response = NextResponse.redirect(new URL(path, origin))
    response.cookies.set(STATE_COOKIE, "", { path: STATE_COOKIE_PATH, maxAge: 0 })
    return response
  }

  const profile = await requireActiveProfile()
  if (!profile) {
    return redirect("/login")
  }

  if (oauthError || !code || !state || !verifyState(state, profile.id, cookieNonce)) {
    return redirect("/agenda?google=error")
  }

  try {
    const tokens = await exchangeCode(code)
    if (!tokens.access_token || !tokens.refresh_token) {
      // Sin refresh_token no podemos renovar acceso a futuro.
      return redirect("/agenda?google=error")
    }

    // Google puede devolver tokens SIN el scope de calendario si el usuario no
    // aprobó ese permiso. Guardar igual dejaría la integración "conectada" pero
    // cada sync fallaría con "insufficient scopes". Lo cortamos acá.
    if (!grantedCalendarScope(tokens.scope)) {
      return redirect("/agenda?google=scope_missing")
    }

    const expiry = tokens.expiry_date
      ? new Date(tokens.expiry_date)
      : new Date(Date.now() + 3_600_000)

    const googleEmail = await getGoogleEmail(tokens.id_token)

    await prisma.doctor_google_tokens.upsert({
      where: { doctor_id: profile.id },
      update: {
        access_token: encryptToken(tokens.access_token),
        refresh_token: encryptToken(tokens.refresh_token),
        token_expiry: expiry,
        google_email: googleEmail,
        // Reconectar limpia la marca de conexión rota.
        broken_at: null,
        // "Conectado desde" (tarjeta de la Agenda) muestra la última conexión, no la primera.
        created_at: new Date(),
        updated_at: new Date(),
      },
      create: {
        doctor_id: profile.id,
        access_token: encryptToken(tokens.access_token),
        refresh_token: encryptToken(tokens.refresh_token),
        token_expiry: expiry,
        google_email: googleEmail,
      },
    })

    // Backfill best-effort: sincroniza las citas futuras que quedaron pendientes
    // mientras el doctor estaba desconectado. No bloquea el redirect si falla.
    // El aviso de la Agenda dice cuántas citas se copiaron.
    let copied = 0
    try {
      copied = (await syncPendingAppointments()).synced
    } catch (err) {
      console.error("backfill on connect:", err)
    }

    return redirect(`/agenda?google=connected&n=${copied}`)
  } catch (err) {
    console.error("google oauth callback:", err)
    return redirect("/agenda?google=error")
  }
}
