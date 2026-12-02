"use client"

import { useState } from "react"

// Los 10 códigos de respaldo: se muestran una sola vez (después no se pueden
// volver a ver, solo generar otros). Copiar y descargar para guardarlos.
export default function BackupCodes({ codes }: { codes: string[] }) {
  const [copied, setCopied] = useState(false)

  const text = [
    "Morecedont: códigos de respaldo de la verificación en dos pasos",
    "Cada código sirve una sola vez. Úsalos si no tienes tu teléfono.",
    "",
    ...codes,
  ].join("\n")

  async function copy() {
    try {
      await navigator.clipboard.writeText(codes.join("\n"))
      setCopied(true)
      setTimeout(() => setCopied(false), 2500)
    } catch {
      setCopied(false)
    }
  }

  function download() {
    const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }))
    const a = document.createElement("a")
    a.href = url
    a.download = "morecedont-codigos-de-respaldo.txt"
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div className="space-y-3">
      <ul
        aria-label="Códigos de respaldo"
        className="grid grid-cols-1 min-[360px]:grid-cols-2 gap-2 bg-surface-container-low rounded-lg p-3"
      >
        {codes.map((code) => (
          <li
            key={code}
            className="font-mono text-base text-on-surface text-center bg-surface-container-lowest rounded-md py-2 tracking-wider select-all"
          >
            {code}
          </li>
        ))}
      </ul>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button
          type="button"
          onClick={copy}
          className="h-11 px-4 flex items-center justify-center gap-2 border border-primary text-primary font-semibold text-sm rounded-lg hover:bg-primary/5 transition-colors"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[18px]!">
            {copied ? "check" : "content_copy"}
          </span>
          {copied ? "Copiados" : "Copiar códigos"}
        </button>
        <button
          type="button"
          onClick={download}
          className="h-11 px-4 flex items-center justify-center gap-2 border border-primary text-primary font-semibold text-sm rounded-lg hover:bg-primary/5 transition-colors"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[18px]!">download</span>
          Descargar .txt
        </button>
      </div>
      <p role="status" className="sr-only">
        {copied ? "Códigos copiados." : ""}
      </p>
    </div>
  )
}
