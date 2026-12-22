import "server-only"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { clientIp, consumeRateLimit, type RateLimitRule } from "@/lib/rate-limit"

// Registro de acciones de admin y eventos de seguridad (tabla audit_log). Nunca
// guardar datos clínicos, contraseñas, códigos ni tokens en metadata.

export type AuditAction =
  | "doctor.approved"
  | "doctor.rejected"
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
  }
  return result.message
}
