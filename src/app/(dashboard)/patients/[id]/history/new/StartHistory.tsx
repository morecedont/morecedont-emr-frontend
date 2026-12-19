"use client"

import { useEffect, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { startMedicalHistory } from "@/lib/actions/patients"
import HistorySkeleton from "../[historyId]/components/HistorySkeleton"

// Crea (o reusa) el borrador desde el navegador, con una Server Action, y lleva
// a su detalle. La página no escribe nada al cargarse: ni el prefetch de un link
// ni una recarga crean borradores.
export default function StartHistory({ patientId }: { patientId: string }) {
  const router = useRouter()
  const started = useRef(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (started.current) return
    started.current = true
    const fallback = "No se pudo crear la historia clínica. Intenta de nuevo."
    startMedicalHistory(patientId)
      .then((result) => {
        if (result.error || !result.medicalHistoryId) {
          setError(result.error ?? fallback)
          return
        }
        router.replace(`/patients/${patientId}/history/${result.medicalHistoryId}`)
      })
      .catch(() => setError(fallback))
  }, [patientId, router])

  if (!error) return <HistorySkeleton label="Creando la historia clínica…" />

  return (
    <div className="min-h-screen bg-surface-container-low px-4 sm:px-6 lg:px-8 py-10">
      <div className="max-w-md mx-auto bg-surface-container-lowest rounded-xl p-8 flex flex-col items-center gap-3 text-center">
        <div className="w-16 h-16 rounded-full bg-surface-container flex items-center justify-center">
          <span className="material-symbols-outlined text-outline text-[28px]" aria-hidden="true">
            error
          </span>
        </div>
        <p className="font-bold text-on-surface">No se pudo crear la historia</p>
        <p className="text-sm text-secondary">{error}</p>
        <Link
          href={`/patients/${patientId}`}
          className="mt-2 h-11 px-5 inline-flex items-center gap-2 bg-sidebar-active text-white text-sm font-semibold rounded-lg hover:bg-sidebar-active/90 transition-colors"
        >
          Volver al paciente
        </Link>
      </div>
    </div>
  )
}
