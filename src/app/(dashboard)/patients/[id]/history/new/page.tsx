import { redirect, notFound } from "next/navigation"
import { requireActiveProfile } from "@/lib/session"
import { prisma } from "@/lib/prisma"
import StartHistory from "./StartHistory"

// Solo lee: el borrador lo crea `StartHistory` desde el navegador. Crear datos
// en el render de un GET dejaba un borrador nuevo con cada recarga o "atrás".
export default async function NewHistoryPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const profile = await requireActiveProfile()
  if (!profile) redirect("/login")

  const patient = await prisma.patients.findUnique({
    where: { id },
    select: { current_doctor_id: true },
  })
  if (!patient || patient.current_doctor_id !== profile.id) notFound()

  return <StartHistory patientId={id} />
}
