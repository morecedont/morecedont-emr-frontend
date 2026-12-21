"use client"

// Mini calendario del mes: los días con citas llevan una marca, el rango que se ve
// (la semana o el día) queda resaltado y tocar un día abre la vista de ese día.

import { monthGrid, monthOf, monthTitle, dayNum, monthName } from "@/lib/agenda-rules"

const WEEKDAYS = ["L", "M", "M", "J", "V", "S", "D"]

interface MiniCalendarProps {
  /** Mes que se dibuja, "yyyy-MM". */
  month: string
  today: string
  /** Días con alguna cita. */
  busyDays: Set<string>
  /** Primer y último día resaltados (la semana o el día que se ve). */
  rangeStart: string
  rangeEnd: string
  onShiftMonth: (delta: number) => void
  onPick: (day: string) => void
}

export default function MiniCalendar({ month, today, busyDays, rangeStart, rangeEnd, onShiftMonth, onPick }: MiniCalendarProps) {
  const days = monthGrid(month)
  return (
    <section className="rounded-xl border border-outline-variant/10 bg-surface-container-lowest p-4 shadow-sm" aria-label="Calendario del mes">
      <div className="mb-3 flex items-center justify-between">
        <b className="font-headline text-sm text-on-surface">{monthTitle(`${month}-01`)}</b>
        <div className="flex items-center">
          <button
            type="button"
            onClick={() => onShiftMonth(-1)}
            aria-label="Mes anterior"
            className="grid h-11 w-11 place-items-center rounded-lg text-secondary transition-colors hover:bg-surface-container-low"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-xl">
              chevron_left
            </span>
          </button>
          <button
            type="button"
            onClick={() => onShiftMonth(1)}
            aria-label="Mes siguiente"
            className="grid h-11 w-11 place-items-center rounded-lg text-secondary transition-colors hover:bg-surface-container-low"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-xl">
              chevron_right
            </span>
          </button>
        </div>
      </div>
      <div className="grid grid-cols-7 text-center text-xs font-bold text-secondary" aria-hidden="true">
        {WEEKDAYS.map((d, i) => (
          <span key={i} className="py-1">
            {d}
          </span>
        ))}
      </div>
      <div className="grid grid-cols-7">
        {days.map((day) => {
          const outside = monthOf(day) !== month
          const inRange = day >= rangeStart && day <= rangeEnd
          const isToday = day === today
          const busy = busyDays.has(day)
          return (
            <button
              key={day}
              type="button"
              onClick={() => onPick(day)}
              aria-label={`${dayNum(day)} de ${monthName(day)}${busy ? ", con citas" : ""}`}
              aria-current={isToday ? "date" : undefined}
              className={`relative flex h-11 flex-col items-center justify-center text-sm transition-colors ${
                inRange ? "bg-primary-fixed/60" : "hover:bg-surface-container-low"
              } ${day === rangeStart ? "rounded-l-lg" : ""} ${day === rangeEnd ? "rounded-r-lg" : ""} ${
                outside ? "text-outline" : "text-on-surface"
              }`}
            >
              <span
                className={`grid h-8 w-8 place-items-center rounded-full font-medium ${isToday ? "bg-primary font-bold text-on-primary" : ""}`}
              >
                {dayNum(day)}
              </span>
              {busy && <span aria-hidden="true" className={`absolute bottom-0.5 h-1 w-1 rounded-full ${isToday ? "bg-on-primary" : "bg-primary"}`} />}
            </button>
          )
        })}
      </div>
    </section>
  )
}
