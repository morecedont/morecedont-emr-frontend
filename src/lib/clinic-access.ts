import "server-only"
import { prisma } from "@/lib/prisma"

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * ¿La clínica es del doctor? Cada doctor registra las suyas (clinics.created_by) y
 * solo puede usar esas en citas e historias. Ver src/lib/clinic-rules.ts.
 */
export async function isOwnClinic(doctorId: string, clinicId: string | null | undefined): Promise<boolean> {
  if (!clinicId || !UUID_RE.test(clinicId)) return false
  const clinic = await prisma.clinics.findFirst({
    where: { id: clinicId, created_by: doctorId },
    select: { id: true },
  })
  return clinic !== null
}
