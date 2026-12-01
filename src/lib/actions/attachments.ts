"use server"

import { prisma } from "@/lib/prisma"
import { requireActiveProfile } from "@/lib/session"
import { deleteStorageFile, getSignedUrls } from "@/lib/storage"
import { revalidatePath } from "next/cache"

export type AttachmentRecord = {
  id: string
  fileName: string
  fileType: string
  filePath: string
  signedUrl: string | null
  uploadedAt: string
  description?: string | null
}

// Save attachment metadata to DB after client uploads to storage
export async function saveAttachment(data: {
  medicalHistoryId: string
  patientId: string
  fileUrl: string
  fileName: string
  fileType: string
  fileSize: number
  description?: string
  category: "image" | "pdf" | "dicom" | "other"
}): Promise<{ attachment?: AttachmentRecord; error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }

  const history = await prisma.medical_histories.findUnique({
    where: { id: data.medicalHistoryId },
    include: { patients: { select: { current_doctor_id: true } } },
  })
  if (!history || history.patients.current_doctor_id !== profile.id) {
    return { error: "No autorizado" }
  }

  // El archivo tiene que estar en la carpeta del doctor de la sesión, para este
  // paciente y esta historia (la ruta que arma buildStoragePath).
  const expectedPrefix = `${profile.id}/${history.patient_id}/${history.id}/`
  const fileName = data.fileUrl.slice(expectedPrefix.length)
  if (
    !data.fileUrl.startsWith(expectedPrefix) ||
    fileName.length === 0 ||
    fileName.includes("/")
  ) {
    return { error: "No autorizado" }
  }

  const attachment = await prisma.attachments.create({
    data: {
      medical_history_id: data.medicalHistoryId,
      file_url: data.fileUrl,
      file_type: data.fileType,
      description: data.description ?? data.fileName,
    },
  })

  revalidatePath(`/patients/${data.patientId}`)
  revalidatePath(
    `/patients/${data.patientId}/history/${data.medicalHistoryId}`
  )

  return {
    attachment: {
      id: attachment.id,
      fileName: attachment.description ?? data.fileName,
      fileType: attachment.file_type ?? data.fileType,
      filePath: attachment.file_url,
      signedUrl: null,
      uploadedAt: attachment.uploaded_at.toISOString(),
      description: attachment.description,
    },
  }
}

// Get attachments with signed URLs for a history
export async function getAttachmentsWithUrls(
  medicalHistoryId: string
): Promise<{ attachments?: AttachmentRecord[]; error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }

  const history = await prisma.medical_histories.findUnique({
    where: { id: medicalHistoryId },
    include: { patients: { select: { current_doctor_id: true } } },
  })

  if (!history) return { error: "No encontrado" }
  if (history.patients.current_doctor_id !== profile.id) return { error: "No autorizado" }

  const attachments = await prisma.attachments.findMany({
    where: { medical_history_id: medicalHistoryId },
    orderBy: { uploaded_at: "desc" },
  })

  const filePaths = attachments.map((a) => a.file_url)
  const signedUrls = await getSignedUrls(filePaths)

  return {
    attachments: attachments.map((a) => ({
      id: a.id,
      fileName: a.description ?? "Archivo",
      fileType: a.file_type ?? "",
      filePath: a.file_url,
      signedUrl: signedUrls[a.file_url] ?? null,
      uploadedAt: a.uploaded_at.toISOString(),
      description: a.description,
    })),
  }
}

export interface PatientAttachmentRecord {
  id: string
  fileName: string
  fileType: string
  filePath: string
  signedUrl: string | null
  uploadedAt: string
  description: string | null
  historyId: string
  historyCreatedAt: string
  clinicName: string | null
}

export async function getPatientAttachmentsWithUrls(
  patientId: string
): Promise<{ attachments?: PatientAttachmentRecord[]; error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }

  const patient = await prisma.patients.findUnique({
    where: { id: patientId },
    select: { current_doctor_id: true },
  })
  if (!patient || patient.current_doctor_id !== profile.id) return { error: "No autorizado" }

  const attachments = await prisma.attachments.findMany({
    where: {
      medical_histories: { patient_id: patientId },
    },
    include: {
      medical_histories: {
        select: {
          id: true,
          created_at: true,
          clinics: { select: { name: true } },
        },
      },
    },
    orderBy: { uploaded_at: "desc" },
  })

  if (attachments.length === 0) return { attachments: [] }

  const filePaths = attachments.map((a) => a.file_url)
  const signedUrls = await getSignedUrls(filePaths)

  return {
    attachments: attachments.map((a) => ({
      id: a.id,
      fileName: a.description ?? a.file_url.split("/").pop() ?? "Archivo",
      fileType: a.file_type ?? "",
      filePath: a.file_url,
      signedUrl: signedUrls[a.file_url] ?? null,
      uploadedAt: a.uploaded_at.toISOString(),
      description: a.description,
      historyId: a.medical_histories.id,
      historyCreatedAt: a.medical_histories.created_at.toISOString(),
      clinicName: a.medical_histories.clinics?.name ?? null,
    })),
  }
}

// Delete attachment — removes from DB and storage
export async function deleteAttachment(
  attachmentId: string,
  patientId: string
): Promise<{ success?: boolean; error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }

  // El permiso se valida contra el paciente real del archivo (no solo contra el
  // patientId que manda el cliente). Mismo error si no existe o no es del doctor.
  const attachment = await prisma.attachments.findFirst({
    where: {
      id: attachmentId,
      medical_histories: {
        patient_id: patientId,
        patients: { current_doctor_id: profile.id },
      },
    },
  })

  if (!attachment) return { error: "No autorizado" }

  await prisma.attachments.delete({ where: { id: attachmentId } })
  await deleteStorageFile(attachment.file_url)

  revalidatePath(`/patients/${patientId}`)
  revalidatePath(
    `/patients/${patientId}/history/${attachment.medical_history_id}`
  )

  return { success: true }
}
