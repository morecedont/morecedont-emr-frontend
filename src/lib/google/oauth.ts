// Cliente OAuth2 web de Google + helpers de state (CSRF).
// Server-only.

import { google } from "googleapis"
import crypto from "crypto"

// Scope de calendario imprescindible: sin él no podemos crear/editar eventos.
// Google puede NO concederlo (usuario no aprueba el permiso, app en Testing sin
// el scope registrado, etc.), así que el callback lo valida explícitamente.
export const CALENDAR_EVENTS_SCOPE =
  "https://www.googleapis.com/auth/calendar.events"

// Lectura/escritura de eventos del calendario del doctor + email de la cuenta
// (openid/userinfo.email) para mostrar con qué correo quedó integrado.
const SCOPES = [
  CALENDAR_EVENTS_SCOPE,
  "openid",
  "https://www.googleapis.com/auth/userinfo.email",
]

/** True si la lista de scopes concedidos incluye el de eventos de calendario. */
export function grantedCalendarScope(scope?: string | null): boolean {
  if (!scope) return false
  return scope.split(" ").includes(CALENDAR_EVENTS_SCOPE)
}

export function createOAuthClient() {
  return new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET,
    process.env.GOOGLE_OAUTH_REDIRECT_URI
  )
}

export function getAuthUrl(state: string): string {
  return createOAuthClient().generateAuthUrl({
    access_type: "offline", // necesario para obtener refresh_token
    prompt: "consent", // fuerza refresh_token incluso en re-conexiones
    scope: SCOPES,
    include_granted_scopes: true,
    state,
  })
}

export async function exchangeCode(code: string) {
  const { tokens } = await createOAuthClient().getToken(code)
  return tokens
}

/**
 * Email de la cuenta de Google que autorizó. Lo saca del id_token (firmado por
 * Google, verificado contra sus certs). Devuelve null si no vino el scope email.
 */
export async function getGoogleEmail(idToken?: string | null): Promise<string | null> {
  if (!idToken) return null
  try {
    const ticket = await createOAuthClient().verifyIdToken({
      idToken,
      audience: process.env.GOOGLE_CLIENT_ID,
    })
    return ticket.getPayload()?.email ?? null
  } catch (err) {
    console.error("getGoogleEmail:", err)
    return null
  }
}

// ─── State anti-CSRF ──────────────────────────────────────────────────────────
// state = doctorId.vencimiento.nonce.HMAC(AUTH_SECRET). El nonce también va en una
// cookie httpOnly que solo tiene el navegador que inició la conexión. Así, un state
// filtrado (historial, logs, Referer) no sirve: vence a los 10 minutos, se usa una
// sola vez (el callback borra la cookie) y no funciona en otro navegador.

export const STATE_COOKIE = "google_oauth_state"
export const STATE_COOKIE_PATH = "/api/google/callback"
export const STATE_TTL_SECONDS = 600

function stateMac(payload: string): string {
  const secret = process.env.AUTH_SECRET
  // Sin secreto, el HMAC se podría calcular con una clave vacía: mejor fallar.
  if (!secret) throw new Error("AUTH_SECRET no configurado: requerido para firmar el state de OAuth")
  return crypto.createHmac("sha256", secret).update(payload).digest("base64url")
}

function safeEqual(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && crypto.timingSafeEqual(x, y)
}

/** Crea el state para la URL de Google y el nonce que va en la cookie. */
export function createState(doctorId: string, now = Date.now()): { state: string; nonce: string } {
  const nonce = crypto.randomBytes(32).toString("base64url")
  const expiresAt = Math.floor(now / 1000) + STATE_TTL_SECONDS
  const payload = `${doctorId}.${expiresAt}.${nonce}`
  return { state: `${payload}.${stateMac(payload)}`, nonce }
}

/**
 * True solo si el state está firmado por nosotros, es del doctor de la sesión,
 * no venció y su nonce coincide con el de la cookie de este navegador.
 */
export function verifyState(
  state: string,
  expectedDoctorId: string,
  cookieNonce: string | undefined,
  now = Date.now()
): boolean {
  if (!cookieNonce) return false
  const parts = state.split(".")
  if (parts.length !== 4) return false
  const [doctorId, expiresAt, nonce, mac] = parts
  if (!safeEqual(mac, stateMac(`${doctorId}.${expiresAt}.${nonce}`))) return false
  if (doctorId !== expectedDoctorId) return false
  if (!safeEqual(nonce, cookieNonce)) return false
  const exp = Number(expiresAt)
  return Number.isInteger(exp) && exp * 1000 > now
}
