"use client"

// "Próximas citas": las 4 siguientes, de cualquier mes. Tocar una abre ese día y la cita.

import { relativeDay, time12 } from "@/lib/agenda-rules"
import { venezuelaParts } from "@/lib/venezuela-time"
import type { Appointment } from "@/types/appointments"

const DOT: Record<string, string> = {
  confirmed: "bg-success-accent",
  scheduled: "bg-amber-accent",
}
const DOT_LABEL: Record<string, string> = { confirmed: "Confirmada", scheduled: "Agendada" }

interface UpcomingListProps {
  items: Appointment[]
  today: string
  onPick: (appointment: Appointment) => void
}

export default function UpcomingList({ items, today, onPick }: UpcomingListProps) {
  return (
    <section className="rounded-xl border border-outline-variant/10 bg-surface-container-lowest p-4 shadow-sm" aria-label="Próximas citas">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="font-headline text-sm font-bold text-on-surface">Próximas citas</h2>
        {items.length > 0 && (
          <span className="rounded-full bg-primary-fixed px-2.5 py-0.5 text-xs font-bold text-primary">{items.length}</span>
        )}
      </div>

      {items.length === 0 ? (
        <div className="flex items-start gap-3 rounded-lg bg-surface-container-low p-3">
          <span aria-hidden="true" className="material-symbols-outlined text-secondary">
            schedule
          </span>
          <span className="flex flex-col">
            <b className="text-sm text-on-surface">Sin citas próximas</b>
            <span className="text-xs text-secondary">Las que agendes aparecen aquí, en orden.</span>
          </span>
        </div>
      ) : (
        <ul className="flex flex-col gap-1">
          {items.map((a) => {
            const { date, time } = venezuelaParts(new Date(a.scheduled_at))
            return (
              <li key={a.id}>
                <button
                  type="button"
                  onClick={() => onPick(a)}
                  className="flex h-auto min-h-11 w-full items-center gap-3 rounded-lg p-2 text-left transition-colors hover:bg-surface-container-low"
                >
                  <span className="flex w-16 shrink-0 flex-col">
                    <small className="text-xs font-bold text-secondary">{relativeDay(date, today)}</small>
                    <b className="text-sm text-on-surface">{time12(time)}</b>
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <b className="truncate text-sm text-on-surface">{a.patient.full_name}</b>
                    <small className="truncate text-xs text-secondary">{a.treatment_type ?? "Sin motivo"}</small>
                  </span>
                  <span
                    role="img"
                    aria-label={DOT_LABEL[a.status] ?? a.status}
                    title={DOT_LABEL[a.status]}
                    className={`h-2.5 w-2.5 shrink-0 rounded-full ${DOT[a.status] ?? "bg-outline"}`}
                  />
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
