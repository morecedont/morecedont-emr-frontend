import "server-only"
import { createClient, type SupabaseClient } from "@supabase/supabase-js"

// Supabase solo se usa como base (vía Prisma) y como Storage. La sesión es de
// Better Auth, así que Storage no ve a la persona: el servidor entra con la
// service role y cada action valida antes el acceso al paciente o la historia.
// La service role nunca sale del servidor (este módulo es server-only).

export const BUCKET = "clinical-records"
// 10 minutos: alcanza para ver y bajar. Si a alguien le quitan el acceso, los links
// que ya tenía dejan de servir pronto. "Ver" y "Bajar" piden una URL nueva al
// servidor (getAttachmentUrl), así que una página abierta más tiempo sigue andando.
const SIGNED_URL_EXPIRY = 600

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

/**
 * Primeros `bytes` bytes de un archivo del bucket, para reconocer su tipo real.
 * Pide solo ese rango y corta la descarga apenas los tiene (un archivo puede pesar
 * 150 MB). null si no se pudo leer.
 */
export async function readFileHead(filePath: string, bytes: number): Promise<Uint8Array | null> {
  const url = await getSignedUrl(filePath)
  if (!url) return null
  try {
    const res = await fetch(url, { headers: { Range: `bytes=0-${bytes - 1}` }, cache: "no-store" })
    if (!res.ok || !res.body) return null
    const reader = res.body.getReader()
    const head = new Uint8Array(bytes)
    let filled = 0
    while (filled < bytes) {
      const { done, value } = await reader.read()
      if (done || !value) break
      const take = Math.min(value.length, bytes - filled)
      head.set(value.subarray(0, take), filled)
      filled += take
    }
    await reader.cancel().catch(() => {})
    return head.subarray(0, filled)
  } catch (err) {
    console.error("readFileHead:", err)
    return null
  }
}
