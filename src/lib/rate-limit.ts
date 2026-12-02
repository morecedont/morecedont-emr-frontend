import "server-only"
import { createHash } from "node:crypto"
import { headers } from "next/headers"
import { prisma } from "@/lib/prisma"

// Límite de intentos para las Server Actions de auth. El limitador de Better Auth
// solo corre en su handler HTTP, y aquí no hay handler: las actions llaman a
// auth.api.* directo, así que el límite se pone aquí, en la base (tabla rate_limit),
// para que valga igual en todas las instancias de Vercel.

export type RateLimitRule = {
  /** Qué se cuenta, por ejemplo "login:email". */
  scope: string
  /** El valor contado (correo, IP, id de la cuenta). Se guarda como hash. */
  value: string
  limit: number
  windowSeconds: number
}

const MINUTE = 60
export const WINDOW_15_MIN = 15 * MINUTE
export const WINDOW_1_HOUR = 60 * MINUTE

function keyFor(scope: string, value: string): string {
  // Hash para no guardar correos ni IP en claro en esta tabla.
  const hash = createHash("sha256").update(value.toLowerCase()).digest("hex").slice(0, 32)
  return `${scope}:${hash}`
}

/**
 * Suma un intento a la clave y devuelve cuántos segundos faltan si se pasó del
 * límite (null si no). Es atómico: INSERT … ON CONFLICT en una sola sentencia.
 */
async function hit(rule: RateLimitRule): Promise<{ retry: number; first: boolean } | null> {
  const key = keyFor(rule.scope, rule.value)
  const rows = await prisma.$queryRaw<{ count: number; retry: number }[]>`
    INSERT INTO "rate_limit" ("key", "count", "reset_at")
    VALUES (${key}, 1, now() + make_interval(secs => ${rule.windowSeconds}))
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "rate_limit"."reset_at" <= now() THEN 1 ELSE "rate_limit"."count" + 1 END,
      "reset_at" = CASE WHEN "rate_limit"."reset_at" <= now() THEN EXCLUDED."reset_at" ELSE "rate_limit"."reset_at" END
    RETURNING "count", CEIL(EXTRACT(EPOCH FROM ("reset_at" - now())))::int AS "retry"`
  const row = rows[0]
  if (!row || row.count <= rule.limit) return null
  return { retry: Math.max(1, row.retry), first: row.count === rule.limit + 1 }
}

/** Borra de vez en cuando las filas vencidas, para que la tabla no crezca. */
function sweepExpired() {
  if (Math.random() > 0.02) return
  prisma.rate_limit.deleteMany({ where: { resetAt: { lt: new Date() } } }).catch((err) => {
    console.error("rateLimit sweep:", err)
  })
}

function waitMessage(seconds: number): string {
  const minutes = Math.ceil(seconds / MINUTE)
  return minutes <= 1
    ? "Demasiados intentos. Espera un minuto e intenta de nuevo."
    : `Demasiados intentos. Espera ${minutes} minutos e intenta de nuevo.`
}

export type RateLimitResult =
  | { limited: false }
  | {
      limited: true
      message: string
      scope: string
      /** true solo en el primer intento rechazado de la ventana (para auditarlo una vez). */
      first: boolean
    }

/**
 * Cuenta un intento en cada regla. Si alguna se pasó, devuelve el mensaje para el
 * usuario. Si la base falla no bloquea el login: deja pasar y lo anota.
 */
export async function consumeRateLimit(rules: RateLimitRule[]): Promise<RateLimitResult> {
  sweepExpired()
  try {
    let worst: { retry: number; first: boolean; scope: string } | null = null
    for (const rule of rules) {
      if (!rule.value) continue
      const over = await hit(rule)
      if (over && (!worst || over.retry > worst.retry)) worst = { ...over, scope: rule.scope }
    }
    return worst
      ? { limited: true, message: waitMessage(worst.retry), scope: worst.scope, first: worst.first }
      : { limited: false }
  } catch (err) {
    console.error("rateLimit:", err)
    return { limited: false }
  }
}

/** Reinicia una clave, por ejemplo la del correo después de un login correcto. */
export async function resetRateLimit(scope: string, value: string): Promise<void> {
  try {
    await prisma.rate_limit.deleteMany({ where: { key: keyFor(scope, value) } })
  } catch (err) {
    console.error("rateLimit reset:", err)
  }
}

/**
 * IP de quien llama. En Vercel, x-forwarded-for la pone la plataforma (el primer
 * valor es el cliente) y x-real-ip también. En local puede no haber ninguna.
 */
export async function clientIp(): Promise<string> {
  const h = await headers()
  const forwarded = h.get("x-forwarded-for")?.split(",")[0]?.trim()
  return forwarded || h.get("x-real-ip")?.trim() || "local"
}
