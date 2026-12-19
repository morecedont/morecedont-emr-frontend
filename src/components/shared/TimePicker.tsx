"use client"

// Selector de hora de Morecedont: nunca el reloj del navegador.
// Valor como "HH:mm" (24 h), igual que <input type="time">; se muestra en AM/PM.
// Teclado: flechas recorren la lista (3 columnas), Enter elige, Escape cierra.

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react"

const pad = (n: number) => String(n).padStart(2, "0")
export const toMinutes = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number)
  return h * 60 + m
}
export const fromMinutes = (m: number) => `${pad(Math.floor(m / 60))}:${pad(m % 60)}`
/** "9:00 AM" */
export function ampmLabel(hhmm: string): string {
  if (!/^\d{2}:\d{2}$/.test(hhmm)) return ""
  const [h, m] = hhmm.split(":").map(Number)
  return `${h % 12 || 12}:${pad(m)} ${h < 12 ? "AM" : "PM"}`
}

const COLS = 3

type Props = {
  id: string
  value: string
  onChange: (value: string) => void
  /** Primera y última hora de la lista, y el salto en minutos. */
  start?: string
  end?: string
  step?: number
  /** Las horas hasta esta (incluida) no se pueden elegir, por ejemplo las que ya pasaron hoy. */
  disabledUntil?: string | null
  /** Marca una hora como ocupada (se puede elegir igual). */
  isBusy?: (hhmm: string) => boolean
  placeholder?: string
  invalid?: boolean
  describedBy?: string
  labelledBy?: string
}

export default function TimePicker({
  id,
  value,
  onChange,
  start = "07:00",
  end = "20:00",
  step = 15,
  disabledUntil,
  isBusy,
  placeholder = "Elige la hora",
  invalid,
  describedBy,
  labelledBy,
}: Props) {
  const panelId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)

  const times: string[] = []
  for (let m = toMinutes(start); m <= toMinutes(end); m += step) times.push(fromMinutes(m))
  const isOff = (t: string) => !!disabledUntil && t <= disabledUntil
  const [focus, setFocus] = useState(value)

  useEffect(() => {
    if (!open) return
    function onDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("mousedown", onDown)
    return () => document.removeEventListener("mousedown", onDown)
  }, [open])

  useEffect(() => {
    if (!open) return
    const el = listRef.current?.querySelector<HTMLButtonElement>(`[data-time="${focus}"]`)
    if (el) {
      el.focus({ preventScroll: true })
      el.scrollIntoView({ block: "nearest" })
    }
  }, [open, focus])

  function openPanel() {
    const firstFree = times.find((t) => !isOff(t) && t >= "09:00") ?? times.find((t) => !isOff(t)) ?? times[0]
    setFocus(value && !isOff(value) ? value : firstFree)
    setOpen(true)
  }

  function close() {
    setOpen(false)
    rootRef.current?.querySelector<HTMLButtonElement>(`#${CSS.escape(id)}`)?.focus()
  }

  function pick(t: string) {
    if (isOff(t)) return
    onChange(t)
    close()
  }

  function onListKey(e: KeyboardEvent) {
    if (e.key === "Escape") {
      e.stopPropagation()
      close()
      return
    }
    const delta: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -COLS, ArrowDown: COLS }
    if (e.key in delta) {
      e.preventDefault()
      let i = times.indexOf(focus) + delta[e.key]
      while (i >= 0 && i < times.length && isOff(times[i])) i += Math.sign(delta[e.key])
      if (i >= 0 && i < times.length) setFocus(times[i])
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault()
      pick(focus)
    }
  }

  const label = ampmLabel(value)

  return (
    <div ref={rootRef} className="relative">
      <button
        id={id}
        type="button"
        data-field
        aria-haspopup="listbox"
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
          schedule
        </span>
        <span className={`truncate ${label ? "text-on-surface" : "text-outline/60"}`}>{label || placeholder}</span>
      </button>

      {open && (
        <div
          id={panelId}
          ref={listRef}
          role="listbox"
          aria-label="Elegir hora"
          onKeyDown={onListKey}
          className="absolute right-0 top-full z-40 mt-1.5 grid w-80 max-h-72 grid-cols-3 gap-1 overflow-y-auto overscroll-contain rounded-xl bg-surface-container-lowest p-2 shadow-xl shadow-secondary/15 ring-1 ring-outline-variant/20"
        >
          {times.map((t) => {
            const off = isOff(t)
            const busy = !off && !!isBusy?.(t)
            const selected = t === value
            return (
              <button
                key={t}
                type="button"
                role="option"
                data-time={t}
                aria-selected={selected}
                disabled={off}
                tabIndex={t === focus ? 0 : -1}
                onClick={() => pick(t)}
                className={`flex h-11 flex-col items-center justify-center rounded-lg text-sm leading-tight transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                  selected
                    ? "bg-primary font-bold text-on-primary"
                    : off
                      ? "cursor-default text-outline/50"
                      : busy
                        ? "bg-warning-surface text-warning hover:bg-warning-container"
                        : "text-on-surface hover:bg-surface-container-low hover:text-primary"
                }`}
              >
                {ampmLabel(t)}
                {busy && !selected && <span className="text-xs font-semibold">Ocupado</span>}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
