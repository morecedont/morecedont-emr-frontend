"use client"

// Buscador de pacientes del modal de cita: arranca vacío, busca por nombre o
// cédula entre los pacientes del doctor y, al elegir, queda la tarjeta con "Cambiar".

import { useEffect, useRef, useState, type KeyboardEvent } from "react"
import { searchPatientsForAppointment } from "@/lib/actions/appointments"
import PatientAvatar from "@/components/shared/PatientAvatar"

export type PickedPatient = {
  id: string
  full_name: string
  id_number: string | null
  email: string | null
}

type Props = {
  id: string
  value: PickedPatient | null
  onChange: (patient: PickedPatient | null) => void
  /** "No lo encuentro": pasa a la pestaña de paciente nuevo con lo escrito. */
  onNotFound: (query: string) => void
  invalid?: boolean
  describedBy?: string
  labelledBy?: string
  /** Paciente fijo (al cambiar una cita): sin el botón "Cambiar". */
  locked?: boolean
}

export default function PatientPicker({ id, value, onChange, onNotFound, invalid, describedBy, labelledBy, locked }: Props) {
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<PickedPatient[]>([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [active, setActive] = useState(-1)

  useEffect(() => {
    if (!open) return
    function onDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("mousedown", onDown)
    return () => document.removeEventListener("mousedown", onDown)
  }, [open])

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])

  function search(q: string) {
    setQuery(q)
    setActive(-1)
    setOpen(true)
    if (timer.current) clearTimeout(timer.current)
    if (q.trim().length < 2) {
      setResults([])
      setLoading(false)
      return
    }
    setLoading(true)
    timer.current = setTimeout(async () => {
      try {
        const res = await searchPatientsForAppointment(q)
        setResults(res.map((p) => ({ id: p.id, full_name: p.full_name, id_number: p.id_number, email: p.email })))
      } finally {
        setLoading(false)
      }
    }, 250)
  }

  function pick(p: PickedPatient) {
    onChange(p)
    setOpen(false)
    setQuery("")
    setResults([])
  }

  function onKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!results.length) return
      e.preventDefault()
      setOpen(true)
      setActive((i) => (e.key === "ArrowDown" ? (i + 1) % results.length : (i - 1 + results.length) % results.length))
    } else if (e.key === "Enter") {
      if (!open || !results.length) return
      e.preventDefault()
      pick(results[Math.max(active, 0)])
    } else if (e.key === "Escape" && open) {
      e.stopPropagation()
      setOpen(false)
    }
  }

  if (value) {
    return (
      <div className="flex items-center gap-3 rounded-lg border border-primary bg-primary-fixed/40 py-1.5 pl-2 pr-1">
        <PatientAvatar fullName={value.full_name} size="sm" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-on-surface">{value.full_name}</p>
          <p className="truncate text-xs text-secondary">
            {[value.id_number, value.email || "Sin correo"].filter(Boolean).join(" · ")}
          </p>
        </div>
        {!locked && (
          <button
            type="button"
            onClick={() => {
              onChange(null)
              setTimeout(() => inputRef.current?.focus(), 0)
            }}
            aria-label={`Cambiar paciente (${value.full_name})`}
            className="h-11 px-4 shrink-0 flex items-center gap-2 text-sm font-semibold text-secondary rounded-lg hover:bg-surface-container transition-colors"
          >
            Cambiar
          </button>
        )}
      </div>
    )
  }

  const listId = `${id}-list`
  const short = query.trim().length < 2

  return (
    <div ref={rootRef} className="relative">
      <span aria-hidden="true" className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[20px]! leading-none text-secondary">
        search
      </span>
      <input
        ref={inputRef}
        id={id}
        type="text"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        aria-labelledby={labelledBy}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        autoComplete="off"
        value={query}
        onChange={(e) => search(e.target.value)}
        onFocus={() => query && setOpen(true)}
        onKeyDown={onKey}
        placeholder="Busca por nombre o cédula"
        className={`w-full h-11 text-base bg-surface-container-lowest border rounded-lg pl-10 pr-10 text-on-surface placeholder:text-outline/60 outline-none transition-all focus:ring-2 ${
          invalid ? "border-error/50 focus:ring-error/20 focus:border-error" : "border-outline-variant/40 focus:ring-primary/20 focus:border-primary"
        }`}
      />
      {loading && (
        <span aria-hidden="true" className="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-[18px]! leading-none text-outline">
          progress_activity
        </span>
      )}

      {open && (
        <div
          id={listId}
          role="listbox"
          aria-label="Pacientes"
          className="absolute left-0 right-0 top-full z-40 mt-1.5 max-h-72 overflow-y-auto overscroll-contain rounded-xl bg-surface-container-lowest p-1 shadow-xl shadow-secondary/15 ring-1 ring-outline-variant/20"
        >
          {short ? (
            <p className="px-3 py-3 text-sm text-secondary">Escribe al menos 2 letras del nombre o de la cédula.</p>
          ) : loading && !results.length ? (
            <p className="px-3 py-3 text-sm text-secondary">Buscando…</p>
          ) : !results.length ? (
            <div className="px-3 py-2 text-sm text-secondary">
              <p className="py-1">No encontramos a «{query.trim()}» entre tus pacientes.</p>
              <button
                type="button"
                onClick={() => {
                  setOpen(false)
                  onNotFound(query.trim())
                }}
                className="h-11 px-4 flex items-center gap-2 text-sm font-semibold text-secondary rounded-lg hover:bg-surface-container transition-colors"
              >
                Agéndalo como paciente nuevo
              </button>
            </div>
          ) : (
            results.map((p, i) => (
              <button
                key={p.id}
                id={`${listId}-${i}`}
                type="button"
                role="option"
                aria-selected={i === active}
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => pick(p)}
                className={`flex min-h-11 w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left transition-colors ${
                  i === active ? "bg-surface-container-low" : "hover:bg-surface-container-low"
                }`}
              >
                <PatientAvatar fullName={p.full_name} size="sm" />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-on-surface">{p.full_name}</span>
                  <span className="block truncate text-xs text-secondary">
                    {p.id_number || "Sin cédula"}
                    {p.email ? "" : " · Sin correo"}
                  </span>
                </span>
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}
