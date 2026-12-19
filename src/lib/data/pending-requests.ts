import "server-only"
import type { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"

// Solicitudes de acceso que esperan a un admin: doctores en "pending" que ya
// confirmaron el correo (los otros todavía no terminaron el registro). Lo usan la
// página /solicitudes y el contador del sidebar, para que siempre coincidan.
export const PENDING_REQUESTS_WHERE = {
  status: "pending",
  role: "doctor",
  user: { emailVerified: true },
} satisfies Prisma.profilesWhereInput

export function countPendingRequests(): Promise<number> {
  return prisma.profiles.count({ where: PENDING_REQUESTS_WHERE })
}
