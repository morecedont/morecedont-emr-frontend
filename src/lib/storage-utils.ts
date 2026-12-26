// Pure utility functions safe to import from both server and client components

export const STORAGE_BUCKET = "clinical-records"

// Build storage path
export function buildStoragePath(
  doctorId: string,
  patientId: string,
  historyId: string,
  filename: string
): string {
  const sanitized = filename
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .toLowerCase()
  return `${doctorId}/${patientId}/${historyId}/${Date.now()}_${sanitized}`
}

// Determine file type from MIME type or extension
export function getFileCategory(
  mimeType: string,
  filename: string
): "image" | "pdf" | "dicom" | "other" {
  if (mimeType.startsWith("image/")) return "image"
  if (mimeType === "application/pdf") return "pdf"
  if (
    mimeType === "application/dicom" ||
    filename.toLowerCase().endsWith(".dcm")
  )
    return "dicom"
  return "other"
}

// Format file size for display
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

// Límites de subida (los valida el navegador para avisar rápido y el servidor
// antes de firmar la URL). El bucket tiene el mismo límite de tamaño.
export const MAX_UPLOAD_BYTES = 150 * 1024 * 1024 // 150 MB
export const ALLOWED_UPLOAD_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
  "application/dicom",
  "application/octet-stream",
]

/**
 * ¿Se puede subir? DICOM a veces llega sin tipo o como application/octet-stream: se
 * acepta por la extensión .dcm. Un octet-stream sin .dcm no (podría ser cualquier cosa).
 */
export function isAllowedUpload(mimeType: string, filename: string): boolean {
  if (filename.toLowerCase().endsWith(".dcm")) return true
  return mimeType !== "application/octet-stream" && ALLOWED_UPLOAD_TYPES.includes(mimeType)
}

/** Bytes que hacen falta para reconocer el tipo (DICOM pone "DICM" en el byte 128). */
export const FILE_HEAD_BYTES = 132

export type DetectedFileType =
  | "image/jpeg"
  | "image/png"
  | "image/webp"
  | "application/pdf"
  | "application/dicom"

const startsWith = (bytes: Uint8Array, signature: number[], offset = 0) =>
  bytes.length >= offset + signature.length && signature.every((b, i) => bytes[offset + i] === b)

const ascii = (text: string) => [...text].map((c) => c.charCodeAt(0))

/**
 * Tipo real del archivo según sus primeros bytes, no según el nombre ni lo que dijo
 * el navegador. null si no es ninguno de los permitidos.
 */
export function detectFileType(bytes: Uint8Array): DetectedFileType | null {
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg"
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png"
  if (startsWith(bytes, ascii("RIFF")) && startsWith(bytes, ascii("WEBP"), 8)) return "image/webp"
  if (startsWith(bytes, ascii("%PDF-"))) return "application/pdf"
  if (startsWith(bytes, ascii("DICM"), 128)) return "application/dicom"
  return null
}
