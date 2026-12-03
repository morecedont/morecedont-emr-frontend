// OAuth — inicio del consent. GET porque Google necesita un redirect target;
// las mutaciones de negocio siguen en Server Actions (excepción de protocolo).

import { NextResponse } from "next/server"
import { requireActiveProfile } from "@/lib/session"
import {
  getAuthUrl,
  createState,
  STATE_COOKIE,
  STATE_COOKIE_PATH,
  STATE_TTL_SECONDS,
} from "@/lib/google/oauth"

export async function GET(request: Request) {
  const url = new URL(request.url)
  const profile = await requireActiveProfile()
  if (!profile) {
    return NextResponse.redirect(new URL("/login", url.origin))
  }

  const { state, nonce } = createState(profile.id)
  const response = NextResponse.redirect(getAuthUrl(state))
  // sameSite "lax": la vuelta desde Google es una navegación GET de primer nivel,
  // así que la cookie viaja. Solo se manda al callback.
  response.cookies.set(STATE_COOKIE, nonce, {
    httpOnly: true,
    secure: url.protocol === "https:",
    sameSite: "lax",
    path: STATE_COOKIE_PATH,
    maxAge: STATE_TTL_SECONDS,
  })
  return response
}
