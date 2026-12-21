// Acceso al Google Calendar del doctor: refresh automático de token,
// persistencia cifrada y creación de eventos. Server-only.

import { google, type calendar_v3 } from "googleapis"
import { prisma } from "@/lib/prisma"
import { createOAuthClient } from "./oauth"
import { encryptToken, decryptToken } from "./crypto"

/**
 * Conectada y sana: hay tokens y Google no los rechazó. Con la conexión rota
 * (`broken_at`) devuelve false: las citas quedan pendientes y se copian al reconectar.
 */
export async function isGoogleConnected(doctorId: string): Promise<boolean> {
  const row = await prisma.doctor_google_tokens.findUnique({
    where: { doctor_id: doctorId },
    select: { broken_at: true },
  })
  return row !== null && row.broken_at === null
}

export type GoogleConnectionStatus = "off" | "on" | "broken"

export interface GoogleConnection {
  status: GoogleConnectionStatus
  /** Cuenta de Google (si se capturó). */
  email: string | null
  /** ISO: desde cuándo está conectada. */
  since: string | null
  /** ISO: la última cita copiada a Google sin error. */
  lastSyncAt: string | null
}

/** Estado de la integración para la tarjeta de la Agenda. */
export async function getGoogleConnection(
  doctorId: string
): Promise<GoogleConnection> {
  const row = await prisma.doctor_google_tokens.findUnique({
    where: { doctor_id: doctorId },
    select: { google_email: true, created_at: true, broken_at: true },
  })
  if (!row) return { status: "off", email: null, since: null, lastSyncAt: null }

  const last = await prisma.appointment_sync_log.findFirst({
    where: { status: "ok", appointment: { doctor_id: doctorId } },
    orderBy: { created_at: "desc" },
    select: { created_at: true },
  })
  return {
    status: row.broken_at ? "broken" : "on",
    email: row.google_email,
    since: row.created_at.toISOString(),
    lastSyncAt: last?.created_at.toISOString() ?? null,
  }
}

async function getCalendarForDoctor(
  doctorId: string
): Promise<{ calendar: calendar_v3.Calendar; calendarId: string } | null> {
  const tokenRow = await prisma.doctor_google_tokens.findUnique({
    where: { doctor_id: doctorId },
  })
  // Sin tokens o con la conexión rota no hay a quién llamar.
  if (!tokenRow || tokenRow.broken_at) return null

  const client = createOAuthClient()
  client.setCredentials({
    access_token: decryptToken(tokenRow.access_token),
    refresh_token: decryptToken(tokenRow.refresh_token),
    expiry_date: tokenRow.token_expiry.getTime(),
  })

  // googleapis refresca el access_token solo y emite "tokens" — lo persistimos.
  client.on("tokens", (tokens) => {
    void prisma.doctor_google_tokens
      .update({
        where: { doctor_id: doctorId },
        data: {
          ...(tokens.access_token
            ? { access_token: encryptToken(tokens.access_token) }
            : {}),
          ...(tokens.refresh_token
            ? { refresh_token: encryptToken(tokens.refresh_token) }
            : {}),
          ...(tokens.expiry_date
            ? { token_expiry: new Date(tokens.expiry_date) }
            : {}),
          updated_at: new Date(),
        },
      })
      .catch((e) => console.error("persist refreshed google tokens:", e))
  })

  return {
    calendar: google.calendar({ version: "v3", auth: client }),
    calendarId: tokenRow.calendar_id,
  }
}

export interface CalendarEventInput {
  summary: string
  description?: string
  startISO: string
  durationMinutes: number
}

// El evento queda solo en el calendario del doctor: al paciente le avisa
// Morecedont por correo (src/lib/appointment-notify.ts). Por eso no se invita a
// nadie y Google no manda correos (sendUpdates "none").

export async function createCalendarEvent(
  doctorId: string,
  input: CalendarEventInput
): Promise<{ eventId: string } | { error: string }> {
  try {
    const ctx = await getCalendarForDoctor(doctorId)
    if (!ctx) return { error: "Doctor no conectado a Google Calendar" }

    const start = new Date(input.startISO)
    const end = new Date(start.getTime() + input.durationMinutes * 60_000)

    const res = await ctx.calendar.events.insert({
      calendarId: ctx.calendarId,
      sendUpdates: "none",
      requestBody: {
        summary: input.summary,
        description: input.description,
        start: { dateTime: start.toISOString() },
        end: { dateTime: end.toISOString() },
      },
    })

    const eventId = res.data.id
    if (!eventId) return { error: "Google no devolvió un event id" }
    return { eventId }
  } catch (err) {
    if (await handleInvalidGrant(doctorId, err)) {
      return { error: "reconnect_required" }
    }
    console.error("createCalendarEvent:", err)
    return {
      error: err instanceof Error ? err.message : "Error creando evento",
    }
  }
}

export async function updateCalendarEvent(
  doctorId: string,
  eventId: string,
  input: CalendarEventInput
): Promise<{ eventId: string } | { error: string }> {
  try {
    const ctx = await getCalendarForDoctor(doctorId)
    if (!ctx) return { error: "Doctor no conectado a Google Calendar" }

    const start = new Date(input.startISO)
    const end = new Date(start.getTime() + input.durationMinutes * 60_000)

    // patch parcial: solo los campos que manejamos.
    await ctx.calendar.events.patch({
      calendarId: ctx.calendarId,
      eventId,
      sendUpdates: "none",
      requestBody: {
        summary: input.summary,
        description: input.description,
        start: { dateTime: start.toISOString() },
        end: { dateTime: end.toISOString() },
      },
    })

    return { eventId }
  } catch (err) {
    // Si el evento ya no existe en Google (borrado manual), lo tratamos como
    // "hay que recrearlo": lo señalamos para que el caller decida.
    if (isGoogleNotFound(err)) return { error: "not_found" }
    if (await handleInvalidGrant(doctorId, err)) {
      return { error: "reconnect_required" }
    }
    console.error("updateCalendarEvent:", err)
    return {
      error: err instanceof Error ? err.message : "Error actualizando evento",
    }
  }
}

export async function deleteCalendarEvent(
  doctorId: string,
  eventId: string
): Promise<{ ok: true } | { error: string }> {
  try {
    const ctx = await getCalendarForDoctor(doctorId)
    if (!ctx) return { error: "Doctor no conectado a Google Calendar" }

    await ctx.calendar.events.delete({
      calendarId: ctx.calendarId,
      eventId,
      sendUpdates: "none",
    })
    return { ok: true }
  } catch (err) {
    // Ya borrado en Google (404) o cancelado (410): el objetivo igual se cumplió.
    if (isGoogleNotFound(err)) return { ok: true }
    if (await handleInvalidGrant(doctorId, err)) {
      return { error: "reconnect_required" }
    }
    console.error("deleteCalendarEvent:", err)
    return {
      error: err instanceof Error ? err.message : "Error eliminando evento",
    }
  }
}

// googleapis tira GaxiosError con `.status`/`.code`. 404 = no existe, 410 = gone.
function isGoogleNotFound(err: unknown): boolean {
  const status = (err as { status?: number; code?: number } | null)?.status ??
    (err as { code?: number } | null)?.code
  return status === 404 || status === 410
}

/**
 * `invalid_grant` = el refresh token murió (revocado o expirado — típico en apps
 * OAuth en modo Testing, cuyos refresh tokens caducan a los 7 días). El token
 * guardado ya no sirve para nada.
 */
function isInvalidGrant(err: unknown): boolean {
  const e = err as
    | { message?: string; response?: { data?: { error?: string } } }
    | null
  if (e?.response?.data?.error === "invalid_grant") return true
  return typeof e?.message === "string" && e.message.includes("invalid_grant")
}

/**
 * Ante un `invalid_grant` marcamos la conexión como rota (`broken_at`) en vez de
 * borrar la fila: la Agenda muestra "Se perdió la conexión" con "Reconectar", y las
 * citas quedan pendientes hasta reconectar. Al reconectar, el callback limpia la marca.
 * Devuelve true si el error era invalid_grant.
 */
async function handleInvalidGrant(
  doctorId: string,
  err: unknown
): Promise<boolean> {
  if (!isInvalidGrant(err)) return false
  try {
    await prisma.doctor_google_tokens.updateMany({
      where: { doctor_id: doctorId, broken_at: null },
      data: { broken_at: new Date() },
    })
  } catch (e) {
    console.error("mark google connection as broken:", e)
  }
  return true
}
