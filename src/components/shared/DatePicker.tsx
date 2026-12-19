"use client"

// Selector de fecha de Morecedont: nunca el calendario del navegador.
// Valor como "AAAA-MM-DD" (fecha local, sin hora ni zona), igual que <input type="date">.
// Teclado: flechas mueven el día, Re Pág / Av Pág cambian de mes, Enter elige, Escape cierra.

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react"
import { venezuelaDate } from "@/lib/venezuela-time"

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
const MONTHS_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sept", "oct", "nov", "dic"]
const DAYS_SHORT = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"]
const WEEK_HEAD = ["L", "M", "M", "J", "V", "S", "D"]

const pad = (n: number) => String(n).padStart(2, "0")

export const toDateValue = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export function parseDateValue(v: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(v)
  if (!m) return null
  const d = new Date(+m[1], +m[2] - 1, +m[3])
  return isNaN(d.getTime()) ? null : d
}
/** "Mié 16 dic" */
export function shortDateLabel(v: string): string {
  const d = parseDateValue(v)
  return d ? `${DAYS_SHORT[d.getDay()]} ${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}` : ""
}

type Props = {
  id: string
  value: string
  onChange: (value: string) => void
  /** Primer día elegible ("AAAA-MM-DD"). Los anteriores se ven apagados. */
  min?: string
  /** Días con un punto (por ejemplo, días con citas). */
  marked?: Set<string>
  placeholder?: string
  invalid?: boolean
  describedBy?: string
  labelledBy?: string
}

export default function DatePicker({
  id,
  value,
  onChange,
  min,
  marked,
  placeholder = "Elige la fecha",
  invalid,
  describedBy,
  labelledBy,
}: Props) {
  const panelId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const gridRef = useRef<HTMLDivElement>(null)
  const today = venezuelaDate()
  const [open, setOpen] = useState(false)
  const [focus, setFocus] = useState(() => value || min || today)

  const f = parseDateValue(focus) ?? new Date()
  const year = f.getFullYear()
  const month = f.getMonth()
  const first = (new Date(year, month, 1).getDay() + 6) % 7
  const days = new Date(year, month + 1, 0).getDate()
  const minDate = min ? parseDateValue(min) : null
  const atMinMonth = !!minDate && minDate.getFullYear() === year && minDate.getMonth() === month

  useEffect(() => {
    if (!open) return
    function onDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("mousedown", onDown)
    return () => document.removeEventListener("mousedown", onDown)
  }, [open])

  // Al abrir o moverse con el teclado, el foco va al día activo.
  useEffect(() => {
    if (open) gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${focus}"]`)?.focus()
  }, [open, focus])

  function openPanel() {
    setFocus(value || (min && min > today ? min : today))
    setOpen(true)
  }

  function isDisabled(v: string) {
    return !!min && v < min
  }

  function move(deltaDays: number, deltaMonths = 0) {
    const d = parseDateValue(focus) ?? new Date()
    const next = deltaMonths
      ? new Date(d.getFullYear(), d.getMonth() + deltaMonths, Math.min(d.getDate(), new Date(d.getFullYear(), d.getMonth() + deltaMonths + 1, 0).getDate()))
      : new Date(d.getFullYear(), d.getMonth(), d.getDate() + deltaDays)
    const v = toDateValue(next)
    if (min && v < min) return setFocus(min)
    setFocus(v)
  }

  function pick(v: string) {
    if (isDisabled(v)) return
    onChange(v)
    setOpen(false)
    rootRef.current?.querySelector<HTMLButtonElement>(`#${CSS.escape(id)}`)?.focus()
  }

  function onGridKey(e: KeyboardEvent) {
    const map: Record<string, () => void> = {
      ArrowLeft: () => move(-1),
      ArrowRight: () => move(1),
      ArrowUp: () => move(-7),
      ArrowDown: () => move(7),
      PageUp: () => move(0, -1),
      PageDown: () => move(0, 1),
      Enter: () => pick(focus),
      " ": () => pick(focus),
    }
    if (e.key === "Escape") {
      e.stopPropagation()
      setOpen(false)
      rootRef.current?.querySelector<HTMLButtonElement>(`#${CSS.escape(id)}`)?.focus()
      return
    }
    if (map[e.key]) {
      e.preventDefault()
      map[e.key]()
    }
  }

  const label = value ? shortDateLabel(value) : ""

  return (
    <div ref={rootRef} className="relative">
      <button
        id={id}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={panelId}
        aria-labelledby={labelledBy ? `${labelledBy} ${id}` : undefined}
        aria-describedby={describedBy}
        onClick={() => (open ? setOpen(false) : openPanel())}
        className={`flex w-full h-11 items-center gap-2.5 rounded-lg border bg-surface-container-lowest px-3 text-left text-base transition-all ${
          open
            ? "border-primary ring-2 ring-primary/20"
            : invalid
              ? "border-error/50"
              : "border-outline-variant/40 hover:border-outline-variant"
        }`}
      >
        <span aria-hidden="true" className={`material-symbols-outlined text-[20px]! leading-none ${open ? "text-primary" : "text-secondary"}`}>
          calendar_today
        </span>
        <span className={`truncate ${label ? "text-on-surface" : "text-outline/60"}`}>{label || placeholder}</span>
      </button>

      {open && (
        <div
          id={panelId}
          role="dialog"
          aria-label="Elegir fecha"
          className="absolute left-0 top-full z-40 mt-1.5 w-80 rounded-xl bg-surface-container-lowest p-3 shadow-xl shadow-secondary/15 ring-1 ring-outline-variant/20"
        >
          <div className="mb-2 flex items-center justify-between">
            <button
              type="button"
              onClick={() => move(0, -1)}
              disabled={atMinMonth}
              aria-label="Mes anterior"
              className="grid h-11 w-11 place-items-center rounded-lg text-secondary transition-colors hover:bg-surface-container-low hover:text-primary disabled:opacity-40 disabled:hover:bg-transparent"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[20px]! leading-none">chevron_left</span>
            </button>
            <p className="font-headline text-sm font-bold text-on-surface" aria-live="polite">
              {MONTHS[month].charAt(0).toUpperCase() + MONTHS[month].slice(1)} {year}
            </p>
            <button
              type="button"
              onClick={() => move(0, 1)}
              aria-label="Mes siguiente"
              className="grid h-11 w-11 place-items-center rounded-lg text-secondary transition-colors hover:bg-surface-container-low hover:text-primary"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[20px]! leading-none">chevron_right</span>
            </button>
          </div>

          <div className="grid grid-cols-7 gap-0.5" aria-hidden="true">
            {WEEK_HEAD.map((d, i) => (
              <span key={i} className="grid h-7 place-items-center text-xs font-bold uppercase text-secondary">
                {d}
              </span>
            ))}
          </div>
          <div ref={gridRef} role="grid" onKeyDown={onGridKey} className="grid grid-cols-7 gap-0.5">
            {Array.from({ length: first }, (_, i) => (
              <span key={`b${i}`} />
            ))}
            {Array.from({ length: days }, (_, i) => {
              const v = `${year}-${pad(month + 1)}-${pad(i + 1)}`
              const disabled = isDisabled(v)
              const selected = v === value
              const isToday = v === today
              const dot = !disabled && marked?.has(v)
              return (
                <button
                  key={v}
                  type="button"
                  data-day={v}
                  tabIndex={v === focus ? 0 : -1}
                  disabled={disabled}
                  aria-pressed={selected}
                  aria-current={isToday ? "date" : undefined}
                  aria-label={`${i + 1} de ${MONTHS[month]}${isToday ? ", hoy" : ""}${dot ? ", con citas" : ""}`}
                  onClick={() => pick(v)}
                  className={`relative h-11 rounded-lg text-sm transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    selected
                      ? "bg-primary font-bold text-on-primary"
                      : disabled
                        ? "cursor-default text-outline/50"
                        : isToday
                          ? "font-bold text-primary ring-1 ring-inset ring-primary/30 hover:bg-surface-container-low"
                          : "text-on-surface hover:bg-surface-container-low hover:text-primary"
                  }`}
                >
                  {i + 1}
                  {dot && (
                    <span
                      aria-hidden="true"
                      className={`absolute bottom-1 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full ${selected ? "bg-on-primary" : "bg-primary"}`}
                    />
                  )}
                </button>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
