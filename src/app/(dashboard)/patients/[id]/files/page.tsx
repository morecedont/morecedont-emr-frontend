import { notFound, redirect } from "next/navigation"
import { requireActiveProfile } from "@/lib/session"
import { auditRead } from "@/lib/audit"
import { prisma } from "@/lib/prisma"
import { getPatientAttachmentsWithUrls } from "@/lib/actions/attachments"
import PatientFilesGallery from "./PatientFilesGallery"
import { canReadPatient, isOwner, resolvePatientRole } from "@/lib/patient-access"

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
    select: {
      full_name: true,
      id: true,
      current_doctor_id: true,
      patient_access: { where: { doctor_id: profile.id }, select: { level: true } },
    },
  })
  if (!patient) notFound()
  // Doctor actual o acceso compartido (ver o editar).
  const role = resolvePatientRole(patient.current_doctor_id, patient.patient_access[0]?.level, profile.id)
  if (!canReadPatient(role)) notFound()
  await auditRead({ action: "patient_files.viewed", actorId: profile.id, patientId: id })

  const result = await getPatientAttachmentsWithUrls(id)
  const attachments = result.attachments ?? []

  return (
    <PatientFilesGallery
      patient={{ id: patient.id, full_name: patient.full_name }}
      attachments={attachments}
      patientId={id}
      canDelete={isOwner(role)}
    />
  )
}
