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

type ClinicTx = Pick<typeof prisma, "clinics" | "doctor_clinics">

/**
 * La clínica que usa `doctorId` en lugar de `clinicId`. Si ya es suya, es la misma.
 * Si no, la suya con el mismo nombre, o una copia nueva (nombre, dirección y teléfono).
 * La usa el traspaso: las citas futuras pasan al doctor nuevo en el mismo lugar, pero
 * con una clínica suya (igual que scripts/sql/2026-12-clinicas-individuales.sql).
 */
export async function ownClinicFor(tx: ClinicTx, clinicId: string, doctorId: string): Promise<string> {
  const clinic = await tx.clinics.findUnique({
    where: { id: clinicId },
    select: { id: true, name: true, address: true, phone: true, created_by: true },
  })
  if (!clinic || clinic.created_by === doctorId) return clinicId
  const same = await tx.clinics.findFirst({
    where: { created_by: doctorId, name: { equals: clinic.name, mode: "insensitive" } },
    orderBy: { created_at: "asc" },
    select: { id: true },
  })
  if (same) return same.id
  const copy = await tx.clinics.create({
    data: { name: clinic.name, address: clinic.address, phone: clinic.phone, created_by: doctorId },
    select: { id: true },
  })
  await tx.doctor_clinics.create({ data: { doctor_id: doctorId, clinic_id: copy.id } })
  return copy.id
}
