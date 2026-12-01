import { notFound, redirect } from "next/navigation"
import { requireActiveProfile } from "@/lib/session"
import { prisma } from "@/lib/prisma"
import { getPatientAttachmentsWithUrls } from "@/lib/actions/attachments"
import PatientFilesGallery from "./PatientFilesGallery"

export default async function PatientFilesPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const profile = await requireActiveProfile()
  if (!profile) redirect("/login")

  const patient = await prisma.patients.findUnique({
    where: { id },
    select: { full_name: true, id: true, current_doctor_id: true },
  })
  if (!patient) notFound()
  if (patient.current_doctor_id !== profile.id) notFound()

  const result = await getPatientAttachmentsWithUrls(id)
  const attachments = result.attachments ?? []

  return (
    <PatientFilesGallery
      patient={patient}
      attachments={attachments}
      patientId={id}
    />
  )
}
