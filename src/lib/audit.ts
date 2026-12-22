import "server-only"
import type { Prisma } from "@prisma/client"
import { after } from "next/server"
import { prisma } from "@/lib/prisma"
import { READ_DEDUPE_SECONDS, readAuditKey, shouldRecordRead, type ReadAction, type ReadEntry } from "@/lib/read-audit-rules"
import { clientIp, consumeRateLimit, type RateLimitRule } from "@/lib/rate-limit"
import { alertAdmins } from "@/lib/security-alerts"

// Registro de acciones de admin y eventos de seguridad (tabla audit_log). Nunca
// guardar datos clínicos, contraseñas, códigos ni tokens en metadata.

export type AuditAction =
  | "doctor.approved"
  | "doctor.rejected"
  | "doctor.suspended"
  | "doctor.reactivated"
  | "two_factor.enabled"
  | "two_factor.backup_codes_regenerated"
  | "two_factor.restarted"
  | "two_factor.reset_by_admin"
  | "two_factor.locked"
  | "password.changed"
  | "password.reset"
  | "session.others_revoked"
  | "rate_limit.exceeded"
  | "patient_access.granted"
  | "patient_access.changed"
  | "patient_access.revoked"
  | ReadAction

export async function audit(entry: {
  action: AuditAction
  /** Quién lo hizo (null si no hay sesión, por ejemplo un intento de login). */
  actorId?: string | null
  /** Sobre qué cuenta. */
  targetId?: string | null
  metadata?: Prisma.InputJsonObject
}): Promise<void> {
  // Si falla no corta la acción: se anota en el log del servidor.
  try {
    await prisma.audit_log.create({
      data: {
        action: entry.action,
        actorId: entry.actorId ?? null,
        targetId: entry.targetId ?? null,
        metadata: entry.metadata,
        ip: await clientIp(),
      },
    })
  } catch (err) {
    console.error("audit:", entry.action, err)
  }
}

/**
 * Registro de lecturas: quién abrió la ficha, una historia, la galería o un
 * archivo de un paciente. target_id = el paciente (se consulta con el índice
 * (target_id, created_at); ver doc/consultas-auditoria.md). En metadata solo van
 * ids. Se escribe con after(): la página no espera. La misma lectura del mismo
 * doctor no se repite dentro de 10 minutos. Si falla, la página no se entera.
 */
export async function auditRead(entry: ReadEntry): Promise<void> {
  // En las páginas (Server Components) los headers no se pueden leer dentro de
  // after(): la IP se toma antes.
  let ip: string | null = null
  try {
    ip = await clientIp()
  } catch {
    ip = null
  }
  const key = readAuditKey(entry)
  after(async () => {
    try {
      const last = await prisma.audit_log.findFirst({
        where: {
          actorId: entry.actorId,
          action: entry.action,
          targetId: entry.patientId,
          createdAt: { gt: new Date(Date.now() - READ_DEDUPE_SECONDS * 1000) },
          metadata: { path: ["key"], equals: key },
        },
        orderBy: { createdAt: "desc" },
        select: { createdAt: true },
      })
      if (!shouldRecordRead(last?.createdAt)) return
      const metadata: Prisma.InputJsonObject = {
        key,
        ...(entry.historyId ? { historyId: entry.historyId } : {}),
        ...(entry.attachmentId ? { attachmentId: entry.attachmentId } : {}),
      }
      await prisma.audit_log.create({
        data: { action: entry.action, actorId: entry.actorId, targetId: entry.patientId, metadata, ip },
      })
    } catch (err) {
      console.error("auditRead:", entry.action, err)
    }
  })
}

/**
 * Aplica el límite de intentos y, la primera vez que se pasa en la ventana, lo
 * anota en audit_log. Devuelve el mensaje para el usuario, o null si puede seguir.
 */
export async function enforceRateLimit(
  rules: RateLimitRule[],
  who?: { actorId?: string | null; targetId?: string | null }
): Promise<string | null> {
  const result = await consumeRateLimit(rules)
  if (!result.limited) return null
  if (result.first) {
    await audit({
      action: "rate_limit.exceeded",
      actorId: who?.actorId,
      targetId: who?.targetId,
      metadata: { scope: result.scope },
    })
    // Límite de login de un correo: aviso a los admins (uno por cuenta cada hora).
    if (result.scope === "login:email") {
      await alertAdmins({ kind: "login_limit", email: rules.find((r) => r.scope === "login:email")?.value })
    }
  }
  return result.message
}
