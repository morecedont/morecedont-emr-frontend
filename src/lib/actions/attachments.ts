"use server"

import { prisma } from "@/lib/prisma"
import { requireActiveProfile } from "@/lib/session"
import {
  canReadHistory,
  canReadPatient,
  editableHistoryWhere,
  getHistoryAccess,
  getPatientRole,
} from "@/lib/patient-access"
import {
  createSignedUploadUrl,
  deleteStorageFile,
  getSignedUrls,
  storageFileExists,
} from "@/lib/storage"
import { MAX_UPLOAD_BYTES, buildStoragePath, isAllowedUpload } from "@/lib/storage-utils"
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

/**
 * Paso 1 de la subida: valida que la historia sea de un paciente del doctor de la
 * sesión, arma la ruta en su carpeta y devuelve una URL firmada para subir ese
 * archivo desde el navegador. Después se llama a saveAttachment con la ruta.
 */
export async function createAttachmentUpload(data: {
  medicalHistoryId: string
  fileName: string
  fileType: string
  fileSize: number
}): Promise<{ upload?: { path: string; signedUrl: string }; error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }

  if (!data.fileName || typeof data.fileSize !== "number" || data.fileSize <= 0) {
    return { error: "Archivo no válido" }
  }
  if (data.fileSize > MAX_UPLOAD_BYTES) return { error: "Supera el límite de 150 MB" }
  if (!isAllowedUpload(data.fileType ?? "", data.fileName)) return { error: "Tipo de archivo no permitido" }

  // Sube el doctor actual o quien tiene acceso "edit". La ruta va siempre a la
  // carpeta del doctor de la sesión.
  const history = await prisma.medical_histories.findFirst({
    where: editableHistoryWhere(data.medicalHistoryId, profile.id),
    select: { id: true, patient_id: true },
  })
  if (!history) return { error: "No autorizado" }

  const path = buildStoragePath(profile.id, history.patient_id, history.id, data.fileName)
  const signedUrl = await createSignedUploadUrl(path)
  if (!signedUrl) return { error: "No se pudo preparar la subida. Intenta de nuevo." }
  return { upload: { path, signedUrl } }
}

// Paso 2: registra el archivo en la base, una vez que llegó al bucket.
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

  const history = await prisma.medical_histories.findFirst({
    where: editableHistoryWhere(data.medicalHistoryId, profile.id),
    select: { id: true, patient_id: true },
  })
  if (!history) return { error: "No autorizado" }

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
  if (!(await storageFileExists(data.fileUrl))) {
    return { error: "El archivo no terminó de subirse. Intenta de nuevo." }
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

  // Lee quien puede leer la historia: acceso al paciente, o porque la creó.
  const access = await getHistoryAccess(medicalHistoryId, profile.id)
  if (!access) return { error: "No encontrado" }
  if (!canReadHistory(access.role, access.isCreator)) return { error: "No autorizado" }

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

  // Todos los archivos del paciente: doctor actual o acceso compartido.
  if (!canReadPatient(await getPatientRole(patientId, profile.id))) {
    return { error: "No autorizado" }
  }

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
