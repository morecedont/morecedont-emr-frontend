"use client"

// Selector de fecha de Morecedont: nunca el calendario del navegador.
// Valor como "AAAA-MM-DD" (fecha local, sin hora ni zona), igual que <input type="date">.
// Teclado: flechas mueven el día, Re Pág / Av Pág cambian de mes, Enter elige, Escape cierra.
// El título del mes abre la lista de años (para llegar rápido a una fecha de nacimiento).

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react"
import { shouldOpenUp } from "@/lib/panel-placement"
import { venezuelaDate } from "@/lib/venezuela-time"

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"]
const MONTHS_SHORT = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"]
const DAYS_SHORT = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"]
const WEEK_HEAD = ["L", "M", "M", "J", "V", "S", "D"]

/** Alto aproximado del panel de días, para decidir si se abre hacia arriba. */
const PANEL_HEIGHT = 440
/** Sin tope, la lista de años llega 110 años atrás y 10 adelante de hoy. */
const YEARS_BACK = 110
const YEARS_AHEAD = 10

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
/** "16 dic 2026" */
export function fullDateLabel(v: string): string {
  const d = parseDateValue(v)
  return d ? `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]} ${d.getFullYear()}` : ""
}

type Props = {
  id: string
  value: string
  onChange: (value: string) => void
  /** Primer día elegible ("AAAA-MM-DD"). Los anteriores se ven apagados. */
  min?: string
  /** Último día elegible ("AAAA-MM-DD"). Los posteriores se ven apagados (fecha de nacimiento, última visita, pago: hasta hoy). */
  max?: string
  /** Muestra "Borrar": solo en los campos opcionales. */
  clearable?: boolean
  /** Días con un punto (por ejemplo, días con citas). */
  marked?: Set<string>
  placeholder?: string
  invalid?: boolean
  describedBy?: string
  labelledBy?: string
  /** Nombre accesible cuando no hay <label> visible. */
  ariaLabel?: string
}

export default function DatePicker({
  id,
  value,
  onChange,
  min,
  max,
  clearable,
  marked,
  placeholder = "Elegir fecha",
  invalid,
  describedBy,
  labelledBy,
  ariaLabel,
}: Props) {
  const panelId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const gridRef = useRef<HTMLDivElement>(null)
  const yearsRef = useRef<HTMLDivElement>(null)
  const today = venezuelaDate()
  const [open, setOpen] = useState(false)
  const [openUp, setOpenUp] = useState(false)
  const [yearsView, setYearsView] = useState(false)
  const [focus, setFocus] = useState(() => clamp(value || today))

  function clamp(v: string) {
    if (min && v < min) return min
    if (max && v > max) return max
    return v
  }

  const f = parseDateValue(focus) ?? new Date()
  const year = f.getFullYear()
  const month = f.getMonth()
  const first = (new Date(year, month, 1).getDay() + 6) % 7
  const days = new Date(year, month + 1, 0).getDate()
  const prevOk = !min || `${year}-${pad(month + 1)}-01` > min
  const nextOk = !max || `${year}-${pad(month + 1)}-${pad(days)}` < max
  const todayOk = (!min || today >= min) && (!max || today <= max)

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
    if (open && !yearsView) gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${focus}"]`)?.focus()
  }, [open, yearsView, focus])

  // En la lista de años, el año actual queda a la vista y con el foco.
  useEffect(() => {
    if (!open || !yearsView) return
    const current = yearsRef.current?.querySelector<HTMLButtonElement>(`[data-year="${year}"]`)
    current?.scrollIntoView({ block: "center" })
    current?.focus({ preventScroll: true })
    // Solo al entrar a la lista: moverse por ella no debe volver a centrarla.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, yearsView])

  function openPanel() {
    // Abre hacia arriba si abajo no entra el calendario.
    if (rootRef.current) setOpenUp(shouldOpenUp(rootRef.current, PANEL_HEIGHT))
    setFocus(clamp(value || today))
    setYearsView(false)
    setOpen(true)
  }

  function triggerEl() {
    return rootRef.current?.querySelector<HTMLButtonElement>(`#${CSS.escape(id)}`)
  }

  function isDisabled(v: string) {
    return (!!min && v < min) || (!!max && v > max)
  }

  function move(deltaDays: number, deltaMonths = 0) {
    const d = parseDateValue(focus) ?? new Date()
    const next = deltaMonths
      ? new Date(d.getFullYear(), d.getMonth() + deltaMonths, Math.min(d.getDate(), new Date(d.getFullYear(), d.getMonth() + deltaMonths + 1, 0).getDate()))
      : new Date(d.getFullYear(), d.getMonth(), d.getDate() + deltaDays)
    setFocus(clamp(toDateValue(next)))
  }

  function pick(v: string) {
    if (isDisabled(v)) return
    onChange(v)
    setOpen(false)
    triggerEl()?.focus()
  }

  function pickYear(y: number) {
    const day = Math.min(f.getDate(), new Date(y, month + 1, 0).getDate())
    setFocus(clamp(`${y}-${pad(month + 1)}-${pad(day)}`))
    setYearsView(false)
  }

  function clear() {
    onChange("")
    setOpen(false)
    triggerEl()?.focus()
  }

  function onPanelKey(e: KeyboardEvent) {
    if (e.key === "Escape") {
      e.stopPropagation()
      setOpen(false)
      triggerEl()?.focus()
    }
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
    if (map[e.key]) {
      e.preventDefault()
      map[e.key]()
    }
  }

  const label = value ? fullDateLabel(value) : ""
  const monthTitle = `${MONTHS[month].charAt(0).toUpperCase() + MONTHS[month].slice(1)} ${year}`

  const thisYear = parseDateValue(today)?.getFullYear() ?? new Date().getFullYear()
  const topYear = max ? +max.slice(0, 4) : thisYear + YEARS_AHEAD
  const bottomYear = min ? +min.slice(0, 4) : thisYear - YEARS_BACK
  const years: number[] = []
  for (let y = topYear; y >= bottomYear; y--) years.push(y)

  return (
    <div ref={rootRef} className="relative">
      <button
        id={id}
        type="button"
        data-field
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={panelId}
        aria-labelledby={labelledBy ? `${labelledBy} ${id}` : undefined}
        aria-label={labelledBy ? undefined : ariaLabel}
        aria-describedby={describedBy}
        onClick={() => (open ? setOpen(false) : openPanel())}
        className={`flex w-full h-11 items-center gap-2.5 rounded-lg border bg-surface-container-lowest px-3 text-left text-base transition-all ${
          open
            ? "border-primary"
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
          onKeyDown={onPanelKey}
          className={`absolute left-0 z-40 w-80 max-w-[calc(100vw-2rem)] rounded-xl bg-surface-container-lowest p-3 shadow-xl shadow-secondary/15 ring-1 ring-outline-variant/20 ${
            openUp ? "bottom-full mb-1.5" : "top-full mt-1.5"
          }`}
        >
          <div className="mb-2 flex items-center justify-between">
            {yearsView ? (
              <span aria-hidden="true" className="h-11 w-11" />
            ) : (
              <button
                type="button"
                onClick={() => move(0, -1)}
                disabled={!prevOk}
                aria-label="Mes anterior"
                className="grid h-11 w-11 place-items-center rounded-lg text-secondary transition-colors hover:bg-surface-container-low hover:text-primary disabled:opacity-40 disabled:hover:bg-transparent"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[20px]! leading-none">chevron_left</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setYearsView((v) => !v)}
              aria-label={yearsView ? "Volver a los días" : "Elegir año"}
              aria-expanded={yearsView}
              className="flex h-11 items-center gap-1 rounded-lg px-3 font-headline text-sm font-bold text-on-surface transition-colors hover:bg-surface-container-low hover:text-primary"
            >
              <span aria-live="polite">{monthTitle}</span>
              <span
                aria-hidden="true"
                className={`material-symbols-outlined text-[20px]! leading-none transition-transform ${yearsView ? "rotate-180" : ""}`}
              >
                expand_more
              </span>
            </button>
            {yearsView ? (
              <span aria-hidden="true" className="h-11 w-11" />
            ) : (
              <button
                type="button"
                onClick={() => move(0, 1)}
                disabled={!nextOk}
                aria-label="Mes siguiente"
                className="grid h-11 w-11 place-items-center rounded-lg text-secondary transition-colors hover:bg-surface-container-low hover:text-primary disabled:opacity-40 disabled:hover:bg-transparent"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[20px]! leading-none">chevron_right</span>
              </button>
            )}
          </div>

          {yearsView ? (
            <div ref={yearsRef} className="grid max-h-64 grid-cols-4 gap-1 overflow-y-auto overscroll-contain">
              {years.map((y) => (
                <button
                  key={y}
                  type="button"
                  data-year={y}
                  aria-pressed={y === year}
                  onClick={() => pickYear(y)}
                  className={`h-11 rounded-lg text-sm transition-colors ${
                    y === year ? "bg-primary font-bold text-on-primary" : "font-medium text-on-surface hover:bg-surface-container-low hover:text-primary"
                  }`}
                >
                  {y}
                </button>
              ))}
            </div>
          ) : (
            <>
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
                      className={`relative h-11 rounded-lg text-sm transition-colors ${
                        selected
                          ? "bg-primary font-bold text-on-primary"
                          : disabled
                            ? "text-outline/50"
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

              {(clearable || todayOk) && (
                <div className="mt-2 flex items-center justify-between pt-2">
                  {clearable ? (
                    <button
                      type="button"
                      onClick={clear}
                      disabled={!value}
                      className="h-11 rounded-lg px-3 text-sm font-semibold text-primary transition-colors hover:bg-surface-container-low disabled:text-outline/50 disabled:hover:bg-transparent"
                    >
                      Borrar
                    </button>
                  ) : (
                    <span />
                  )}
                  {todayOk && (
                    <button
                      type="button"
                      onClick={() => pick(today)}
                      className="h-11 rounded-lg px-3 text-sm font-semibold text-primary transition-colors hover:bg-surface-container-low"
                    >
                      Hoy
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  )
}
