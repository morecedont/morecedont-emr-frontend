import "server-only"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"

// Supabase solo se usa como base (vía Prisma) y como Storage. La sesión es de
// Better Auth, así que Storage no ve a la persona: el servidor entra con la
// service role y cada action valida antes el acceso al paciente o la historia.
// La service role nunca sale del servidor (este módulo es server-only).

export const BUCKET = "clinical-records"
const SIGNED_URL_EXPIRY = 3600 // 1 hora

// Re-export pure utils for convenience in server-only contexts
export { buildStoragePath, getFileCategory, formatFileSize } from "./storage-utils"

let client: SupabaseClient | null = null
function storage() {
  if (!client) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!url || !key) throw new Error("Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY")
    client = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    })
  }
  return client.storage.from(BUCKET)
}

// Generate a signed URL for a file (server-side)
export async function getSignedUrl(filePath: string): Promise<string | null> {
  try {
    const { data, error } = await storage().createSignedUrl(filePath, SIGNED_URL_EXPIRY)
    if (error || !data) return null
    return data.signedUrl
  } catch (err) {
    console.error("getSignedUrl:", err)
    return null
  }
}

// Generate signed URLs for multiple files at once
export async function getSignedUrls(
  filePaths: string[]
): Promise<Record<string, string>> {
  if (filePaths.length === 0) return {}
  try {
    const { data, error } = await storage().createSignedUrls(filePaths, SIGNED_URL_EXPIRY)
    if (error || !data) return {}
    return Object.fromEntries(
      data
        .filter((item) => item.signedUrl && item.path)
        .map((item) => [item.path!, item.signedUrl])
    )
  } catch (err) {
    console.error("getSignedUrls:", err)
    return {}
  }
}

/**
 * URL firmada para que el navegador suba un archivo a esa ruta exacta (vence en 2
 * horas y no pisa un archivo existente). La ruta la arma el servidor.
 */
export async function createSignedUploadUrl(filePath: string): Promise<string | null> {
  try {
    const { data, error } = await storage().createSignedUploadUrl(filePath)
    if (error || !data) {
      console.error("createSignedUploadUrl:", error)
      return null
    }
    return data.signedUrl
  } catch (err) {
    console.error("createSignedUploadUrl:", err)
    return null
  }
}

/** ¿Existe el archivo en el bucket? (para no registrar una subida que no llegó). */
export async function storageFileExists(filePath: string): Promise<boolean> {
  try {
    const { data, error } = await storage().exists(filePath)
    return !error && data === true
  } catch (err) {
    console.error("storageFileExists:", err)
    return false
  }
}

// Delete a file from storage
export async function deleteStorageFile(filePath: string): Promise<boolean> {
  try {
    const { error } = await storage().remove([filePath])
    return !error
  } catch (err) {
    console.error("deleteStorageFile:", err)
    return false
  }
}
