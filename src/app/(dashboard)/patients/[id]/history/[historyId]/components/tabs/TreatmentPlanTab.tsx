"use client"

import DatePicker from "@/components/shared/DatePicker"
import { venezuelaDate } from "@/lib/venezuela-time"
import RequiredMark from "@/components/shared/RequiredMark"
import { useState, useTransition } from "react"
import { addPayment } from "@/lib/actions/payments"
import DownloadBudgetButton from "@/components/shared/DownloadBudgetButton"

export type TreatmentItem = {
  id: string
  item_number: number
  description: string
  /** Monto del tratamiento, solo si lo escribió quien mira; si no, null. */
  cost: string | null
  /** Quién lo escribió, solo cuando no es quien mira (no se le muestra el monto). */
  authorName: string | null
}

export type TreatmentPayment = {
  id: string
  payment_date: string
  tooth_unit: string | null
  clinical_activity: string
  cost: string
  payment: string
  balance: string | null
}

interface TreatmentPlanTabProps {
  canEdit?: boolean
  items: TreatmentItem[]
  payments: TreatmentPayment[]
  currency: string
  historyId: string
}

// Receta de input del design system. text-base evita el zoom de iOS al enfocar y
// h-11 deja el alto mínimo de 44 px para tocar.
const inputCls =
  "w-full h-11 px-3 text-base bg-surface-container-lowest border border-outline-variant/40 rounded-lg text-on-surface placeholder:text-outline/60 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"

function fmt(val: string): string {
  const n = parseFloat(val)
  return isNaN(n) ? "0.00" : n.toFixed(2)
}

export default function TreatmentPlanTab({ items, payments, currency, historyId, canEdit = true }: TreatmentPlanTabProps) {
  const [showForm, setShowForm] = useState(false)
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  const [form, setForm] = useState({
    payment_date: venezuelaDate(),
    tooth_unit: "",
    clinical_activity: "",
    cost: "",
    payment: "",
  })

  // Cada monto lo ve solo quien lo escribió (ver canSeeAmount): el total suma
  // solo los tratamientos propios, y los pagos que llegan ya son solo los propios.
  // Los totales de pagos salen de sus filas, con el mismo saldo por fila que
  // guarda la base y que muestra el alta.
  const ownItems = items.filter((i) => i.cost !== null)
  const hasAmounts = ownItems.length > 0
  const hasOthersItems = ownItems.length < items.length
  const totalLabel = hasOthersItems ? "Total de tus tratamientos" : "Total"
  const totalCost = ownItems.reduce((acc, i) => acc + parseFloat(i.cost ?? "0"), 0)
  const paymentBalance = (p: TreatmentPayment) =>
    p.balance !== null ? parseFloat(p.balance) : parseFloat(p.cost) - parseFloat(p.payment)
  const totalPaymentsCost = payments.reduce((acc, p) => acc + parseFloat(p.cost), 0)
  const totalPaid = payments.reduce((acc, p) => acc + parseFloat(p.payment), 0)
  const totalBalance = payments.reduce((acc, p) => acc + paymentBalance(p), 0)

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    if (!form.payment_date) {
      setError("Elige la fecha del pago.")
      return
    }
    startTransition(async () => {
      const result = await addPayment(historyId, {
        date: form.payment_date,
        toothUnit: form.tooth_unit,
        clinicalActivity: form.clinical_activity,
        cost: parseFloat(form.cost) || 0,
        payment: parseFloat(form.payment) || 0,
      })
      if (result.error) {
        setError(result.error)
      } else {
        setShowForm(false)
        setForm({ payment_date: venezuelaDate(), tooth_unit: "", clinical_activity: "", cost: "", payment: "" })
        window.location.reload()
      }
    })
  }

  return (
    <div className="space-y-6">
      {/* Treatment items */}
      <div className="bg-surface-container-low rounded-xl overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div className="flex items-center gap-3">
            <h3 className="font-extrabold text-on-surface">Plan de tratamiento</h3>
            {hasAmounts && <span className="text-xs text-secondary font-semibold">{currency}</span>}
          </div>
          {/* Presupuesto en PDF con los tratamientos propios: lógica en
              lib/actions/budget.ts (ver rediseno-logica.md). */}
          {hasAmounts && <DownloadBudgetButton historyId={historyId} />}
        </div>

        {items.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-5 pb-6 text-center">
            <div className="w-12 h-12 rounded-full bg-surface-container-lowest flex items-center justify-center">
              <span aria-hidden="true" className="material-symbols-outlined text-outline text-2xl">medical_services</span>
            </div>
            <p className="text-sm font-bold text-on-surface">Sin ítems de tratamiento</p>
            <p className="text-sm text-secondary">Aún no hay procedimientos en este plan.</p>
          </div>
        ) : (
          <>
            {/* Desktop/tablet table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-outline/10">
                    <th className="text-left px-5 py-2 text-[10px] font-bold uppercase tracking-widest text-secondary w-10">#</th>
                    <th className="text-left px-5 py-2 text-[10px] font-bold uppercase tracking-widest text-secondary">Descripción</th>
                    {hasAmounts && (
                      <th className="text-right px-5 py-2 text-[10px] font-bold uppercase tracking-widest text-secondary">Costo ({currency})</th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {items.map((item) => (
                    <tr key={item.id} className="border-b border-outline/10 last:border-0">
                      <td className="px-5 py-3 text-secondary font-medium">{item.item_number}</td>
                      <td className="px-5 py-3 text-on-surface">
                        {item.description}
                        {item.authorName && (
                          <span className="block text-xs text-secondary">Registrado por {item.authorName}</span>
                        )}
                      </td>
                      {hasAmounts && (
                        <td className="px-5 py-3 text-right font-semibold text-on-surface">
                          {item.cost !== null ? fmt(item.cost) : <span className="text-secondary">—</span>}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
                {hasAmounts && (
                  <tfoot>
                    <tr className="border-t-2 border-outline/20">
                      <td colSpan={2} className="px-5 py-3 text-right font-extrabold text-on-surface">{totalLabel}</td>
                      <td className="px-5 py-3 text-right font-extrabold text-on-surface">{totalCost.toFixed(2)}</td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>

            {/* Mobile cards */}
            <div className="sm:hidden divide-y divide-outline/10">
              {items.map((item) => (
                <div key={item.id} className="px-5 py-3 flex justify-between">
                  <div>
                    <span className="text-[10px] text-secondary font-bold mr-2">#{item.item_number}</span>
                    <span className="text-sm text-on-surface">{item.description}</span>
                    {item.authorName && (
                      <span className="block text-xs text-secondary">Registrado por {item.authorName}</span>
                    )}
                  </div>
                  {item.cost !== null && (
                    <span className="text-sm font-semibold text-on-surface shrink-0 ml-4">{fmt(item.cost)}</span>
                  )}
                </div>
              ))}
              {hasAmounts && (
                <div className="px-5 py-3 flex justify-between font-extrabold">
                  <span className="text-on-surface">{totalLabel}</span>
                  <span className="text-on-surface">{totalCost.toFixed(2)}</span>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Pagos: cada doctor ve y registra solo los suyos (ver canSeeAmount). */}
      {(canEdit || payments.length > 0) && (
      <div className="bg-surface-container-low rounded-xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4">
          <h3 className="font-extrabold text-on-surface">Historial de pagos</h3>
          {canEdit && (
          <button
            onClick={() => setShowForm((v) => !v)}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-sidebar-active text-white text-xs font-semibold rounded-lg"
          >
            <span className="material-symbols-outlined text-[14px]">add</span>
            Agregar pago
          </button>
          )}
        </div>

        {/* Inline add form */}
        {canEdit && showForm && (
          <form onSubmit={handleSubmit} className="mx-5 mb-4 p-4 bg-surface-container rounded-xl space-y-3">
            <p className="text-xs font-bold uppercase tracking-widest text-secondary mb-2">Nuevo pago</p>
            {error && <p className="text-xs text-error">{error}</p>}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <div className="col-span-2 sm:col-span-1">
                <label id="payment-date-label" htmlFor="payment-date" className="text-[10px] font-bold uppercase tracking-widest text-secondary block mb-1">
                  Fecha <RequiredMark />
                </label>
                <DatePicker
                  id="payment-date"
                  labelledBy="payment-date-label"
                  value={form.payment_date}
                  onChange={(v) => setForm((f) => ({ ...f, payment_date: v }))}
                  max={venezuelaDate()}
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase tracking-widest text-secondary block mb-1">U.D.</label>
                <input
                  type="text"
                  value={form.tooth_unit}
                  onChange={(e) => setForm((f) => ({ ...f, tooth_unit: e.target.value }))}
                  placeholder="Ej: 14"
                  className={inputCls}
                />
              </div>
              <div className="col-span-2 sm:col-span-3">
                <label className="text-[10px] font-bold uppercase tracking-widest text-secondary block mb-1">Actividad clínica</label>
                <input
                  type="text"
                  value={form.clinical_activity}
                  onChange={(e) => setForm((f) => ({ ...f, clinical_activity: e.target.value }))}
                  placeholder="Ej: Endodoncia pieza 14"
                  className={inputCls}
                  required
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase tracking-widest text-secondary block mb-1">Costo</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.cost}
                  onChange={(e) => setForm((f) => ({ ...f, cost: e.target.value }))}
                  placeholder="0.00"
                  className={inputCls}
                />
              </div>
              <div>
                <label className="text-[10px] font-bold uppercase tracking-widest text-secondary block mb-1">Abono</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.payment}
                  onChange={(e) => setForm((f) => ({ ...f, payment: e.target.value }))}
                  placeholder="0.00"
                  className={inputCls}
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="h-9 px-4 text-sm font-semibold text-secondary border border-outline/20 rounded-lg"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="h-9 px-4 text-sm font-semibold bg-sidebar-active text-white rounded-lg disabled:opacity-60"
              >
                {isPending ? "Guardando..." : "Guardar"}
              </button>
            </div>
          </form>
        )}

        {payments.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-5 pb-6 text-center">
            <div className="w-12 h-12 rounded-full bg-surface-container-lowest flex items-center justify-center">
              <span aria-hidden="true" className="material-symbols-outlined text-outline text-2xl">history</span>
            </div>
            <p className="text-sm font-bold text-on-surface">Sin pagos registrados</p>
            <p className="text-sm text-secondary">Los pagos del tratamiento aparecerán aquí.</p>
          </div>
        ) : (
          <>
            {/* Desktop/tablet table */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-outline/10">
                    <th className="text-left px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-secondary">Fecha</th>
                    <th className="text-left px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-secondary">U.D.</th>
                    <th className="text-left px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-secondary">Actividad clínica</th>
                    <th className="text-right px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-secondary">Costo</th>
                    <th className="text-right px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-secondary">Abono</th>
                    <th className="text-right px-4 py-2 text-[10px] font-bold uppercase tracking-widest text-secondary">Saldo</th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => {
                    const bal = paymentBalance(p)
                    return (
                      <tr key={p.id} className="border-b border-outline/10 last:border-0">
                        <td className="px-4 py-3 text-secondary whitespace-nowrap">
                          {new Date(p.payment_date).toLocaleDateString("es-ES", { day: "2-digit", month: "short", year: "numeric" })}
                        </td>
                        <td className="px-4 py-3 text-secondary">{p.tooth_unit ?? "—"}</td>
                        <td className="px-4 py-3 text-on-surface">{p.clinical_activity}</td>
                        <td className="px-4 py-3 text-right text-on-surface">{fmt(p.cost)}</td>
                        <td className="px-4 py-3 text-right text-on-surface">{fmt(p.payment)}</td>
                        <td className={`px-4 py-3 text-right font-semibold ${bal <= 0 ? "text-success" : "text-error"}`}>
                          {bal.toFixed(2)}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-outline/20">
                    <td colSpan={3} className="px-4 py-3 text-right font-extrabold text-on-surface">Totales</td>
                    <td className="px-4 py-3 text-right font-extrabold text-on-surface">{totalPaymentsCost.toFixed(2)}</td>
                    <td className="px-4 py-3 text-right font-extrabold text-on-surface">{totalPaid.toFixed(2)}</td>
                    <td className={`px-4 py-3 text-right font-extrabold ${totalBalance <= 0 ? "text-success" : "text-error"}`}>
                      {totalBalance.toFixed(2)}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Mobile cards */}
            <div className="md:hidden divide-y divide-outline/10">
              {payments.map((p) => {
                const bal = paymentBalance(p)
                return (
                  <div key={p.id} className="px-5 py-3 space-y-1">
                    <div className="flex justify-between">
                      <span className="text-xs text-secondary">
                        {new Date(p.payment_date).toLocaleDateString("es-ES", { day: "2-digit", month: "short", year: "numeric" })}
                      </span>
                      {p.tooth_unit && <span className="text-xs text-secondary">U.D. {p.tooth_unit}</span>}
                    </div>
                    <p className="text-sm text-on-surface">{p.clinical_activity}</p>
                    <div className="flex gap-4 text-xs">
                      <span className="text-secondary">Costo: {fmt(p.cost)}</span>
                      <span className="text-secondary">Abono: {fmt(p.payment)}</span>
                      <span className={`font-semibold ${bal <= 0 ? "text-success" : "text-error"}`}>
                        Saldo: {bal.toFixed(2)}
                      </span>
                    </div>
                  </div>
                )
              })}
              <div className="px-5 py-3 grid grid-cols-3 gap-2 text-xs font-bold">
                <span>Costo: {totalPaymentsCost.toFixed(2)}</span>
                <span>Abonado: {totalPaid.toFixed(2)}</span>
                <span className={totalBalance <= 0 ? "text-success" : "text-error"}>Saldo: {totalBalance.toFixed(2)}</span>
              </div>
            </div>
          </>
        )}
      </div>
      )}
    </div>
  )
}
