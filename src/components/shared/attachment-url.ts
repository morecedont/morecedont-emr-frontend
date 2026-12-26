// Links de archivos del lado del navegador. Las URLs firmadas vencen en 10 minutos,
// así que "Ver" y "Bajar" piden una nueva al servidor (getAttachmentUrl), que además
// vuelve a revisar el acceso. Si no se puede, se usa la que vino con la página.
import { getAttachmentUrl } from "@/lib/actions/attachments"

export async function freshAttachmentUrl(id: string, fallback: string | null): Promise<string | null> {
  try {
    const result = await getAttachmentUrl(id)
    return result.url ?? fallback
  } catch {
    return fallback
  }
}

export async function downloadAttachment(file: { id: string; fileName: string; signedUrl: string | null }) {
  const url = await freshAttachmentUrl(file.id, file.signedUrl)
  if (!url) return
  const a = document.createElement("a")
  a.href = url
  a.download = file.fileName
  a.click()
}
