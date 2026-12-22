import "server-only"
import { after } from "next/server"
import { siteUrl } from "@/lib/auth"
import { prisma } from "@/lib/prisma"
import { WINDOW_1_HOUR, clientIp, consumeRateLimit } from "@/lib/rate-limit"
import { sendSecurityAlertEmail } from "@/lib/resend"

// Avisos por correo a los admins activos cuando pasa algo que indica un ataque a
// una cuenta: el bloqueo del 2FA (alguien tiene la contraseña) o el límite de
// intentos de login de un correo. Como mucho un aviso por cuenta y tipo cada hora
// (la cuenta se lleva en rate_limit, con hash). Sin datos clínicos. Si falla, la
// acción que lo dispara no se entera.

export type SecurityAlertKind = "two_factor_locked" | "login_limit"

export async function alertAdmins(alert: {
  kind: SecurityAlertKind
  /** La cuenta atacada: por id (2FA) o por correo (login). */
  userId?: string | null
  email?: string | null
}): Promise<void> {
  try {
    const account = alert.userId
      ? await prisma.profiles.findUnique({ where: { id: alert.userId }, select: { id: true, email: true, full_name: true } })
      : alert.email
        ? await prisma.profiles.findFirst({
            where: { email: { equals: alert.email.trim(), mode: "insensitive" } },
            select: { id: true, email: true, full_name: true },
          })
        : null
    // Un correo que no es de nadie no es una cuenta en riesgo (el límite por IP ya lo frena).
    if (!account) return

    const throttle = await consumeRateLimit([
      { scope: `admin-alert:${alert.kind}`, value: account.id, limit: 1, windowSeconds: WINDOW_1_HOUR },
    ])
    if (throttle.limited) return

    const admins = await prisma.profiles.findMany({
      where: { role: "admin", status: "active" },
      select: { email: true, full_name: true },
    })
    if (admins.length === 0) return
    const ip = await clientIp().catch(() => null)
    let adminUrl = "/solicitudes"
    try {
      adminUrl = `${siteUrl()}/solicitudes`
    } catch {
      /* sin URL configurada: el link queda relativo */
    }

    after(async () => {
      for (const admin of admins) {
        try {
          await sendSecurityAlertEmail({
            to: admin.email,
            adminName: admin.full_name,
            kind: alert.kind,
            accountName: account.full_name,
            accountEmail: account.email,
            ip,
            adminUrl,
          })
        } catch (err) {
          console.error("alertAdmins — email:", err)
        }
      }
    })
  } catch (err) {
    console.error("alertAdmins:", alert.kind, err)
  }
}
