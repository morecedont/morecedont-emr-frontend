"use client"

// Botón "Descargar presupuesto" del plan de tratamiento de una historia.
// Pide los datos a getBudget (revisa el acceso en el servidor) y arma el PDF en el
// navegador. jsPDF se carga recién al tocarlo (lib/pdf/budget-pdf.ts).
// Mostrarlo solo al doctor actual del paciente y con al menos un ítem: los precios
// y presupuestos no se comparten, y con acceso compartido la action responde
// "No autorizado".

import { useTransition } from "react"
import { getBudget } from "@/lib/actions/budget"
import { useToast } from "@/components/shared/Toast"

export default function DownloadBudgetButton({ historyId }: { historyId: string }) {
  const [isPending, startTransition] = useTransition()
  const toast = useToast()

  function handleClick() {
    startTransition(async () => {
      const result = await getBudget(historyId)
      if ("error" in result) {
        toast.error(result.error)
        return
      }
      try {
        const { downloadBudgetPdf } = await import("@/lib/pdf/budget-pdf")
        await downloadBudgetPdf(result.budget)
        toast.success(`Descargaste el presupuesto de ${result.budget.patient.fullName}.`)
      } catch (err) {
        console.error("downloadBudgetPdf:", err)
        toast.error("No pudimos generar el PDF. Intenta de nuevo.")
      }
    })
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isPending}
      aria-busy={isPending}
      className="h-11 px-4 flex items-center justify-center gap-2 border border-primary text-primary font-semibold text-sm rounded-lg hover:bg-primary/5 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
    >
      <span aria-hidden="true" className="material-symbols-outlined text-lg">
        {isPending ? "progress_activity" : "download"}
      </span>
      {isPending ? "Generando…" : "Descargar presupuesto"}
    </button>
  )
}
