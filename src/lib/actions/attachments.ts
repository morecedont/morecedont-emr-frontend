"use server"

import { prisma } from "@/lib/prisma"
import { requireActiveProfile } from "@/lib/session"
import { auditRead } from "@/lib/audit"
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
  getSignedUrl,
  getSignedUrls,
  readFileHead,
  storageFileExists,
} from "@/lib/storage"
import {
  FILE_HEAD_BYTES,
  MAX_UPLOAD_BYTES,
  buildStoragePath,
  detectFileType,
  isAllowedUpload,
} from "@/lib/storage-utils"

// Nombre o descripción del archivo: lo que se ve en la galería.
const DESCRIPTION_MAX = 255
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

  if (
    typeof data?.fileName !== "string" ||
    !data.fileName ||
    data.fileName.length > DESCRIPTION_MAX ||
    typeof data.fileSize !== "number" ||
    data.fileSize <= 0
  ) {
    return { error: "Archivo no válido" }
  }
  if (data.fileSize > MAX_UPLOAD_BYTES) return { error: "Supera el límite de 150 MB" }
  if (typeof data.fileType !== "string" || !isAllowedUpload(data.fileType, data.fileName)) {
    return { error: "Tipo de archivo no permitido" }
  }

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
  const description = typeof data.description === "string" && data.description ? data.description : data.fileName
  if (typeof description !== "string" || !description || description.length > DESCRIPTION_MAX) {
    return { error: `El nombre del archivo puede tener hasta ${DESCRIPTION_MAX} caracteres.` }
  }
  if (!(await storageFileExists(data.fileUrl))) {
    return { error: "El archivo no terminó de subirse. Intenta de nuevo." }
  }

  // El tipo real sale de los primeros bytes, no del nombre ni de lo que dijo el
  // navegador: un .exe renombrado a .pdf no se registra y se borra del bucket.
  const head = await readFileHead(data.fileUrl, FILE_HEAD_BYTES)
  if (!head) return { error: "No se pudo revisar el archivo. Intenta de nuevo." }
  const detected = detectFileType(head)
  if (!detected) {
    await deleteStorageFile(data.fileUrl)
    return { error: "El archivo no es una imagen (JPG, PNG o WEBP), un PDF ni un DICOM válido." }
  }

  const attachment = await prisma.attachments.create({
    data: {
      medical_history_id: data.medicalHistoryId,
      file_url: data.fileUrl,
      file_type: detected,
      description,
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
      fileType: attachment.file_type ?? detected,
      filePath: attachment.file_url,
      signedUrl: null,
      uploadedAt: attachment.uploaded_at.toISOString(),
      description: attachment.description,
    },
  }
}

/**
 * URL firmada nueva para ver o bajar un archivo (vence en 10 minutos). Se pide al
 * tocar "Ver" o "Bajar", así que vuelve a revisar el acceso cada vez: a quien le
 * quitaron el acceso ya no le sirve.
 */
export async function getAttachmentUrl(
  attachmentId: string
): Promise<{ url?: string; error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }
  if (typeof attachmentId !== "string" || !attachmentId) return { error: "No autorizado" }

  const attachment = await prisma.attachments
    .findUnique({ where: { id: attachmentId }, select: { file_url: true, medical_history_id: true } })
    .catch(() => null)
  if (!attachment) return { error: "No autorizado" }

  const access = await getHistoryAccess(attachment.medical_history_id, profile.id)
  if (!access || !canReadHistory(access.role, access.isCreator)) return { error: "No autorizado" }

  // Se anota antes de firmar: el intento de abrir cuenta aunque Storage falle.
  await auditRead({
    action: "attachment.opened",
    actorId: profile.id,
    patientId: access.patientId,
    historyId: attachment.medical_history_id,
    attachmentId,
  })
  const url = await getSignedUrl(attachment.file_url)
  if (!url) return { error: "No se pudo abrir el archivo. Intenta de nuevo." }
  return { url }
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
