"use client"

// Barra de la lista de Pacientes: pestañas (Mis pacientes / Compartidos conmigo), buscador,
// clínica y estado. Todo vive en la URL (?view, ?search, ?clinic, ?status) y se filtra en la
// consulta, antes de paginar. El filtro de clínica es el Select compartido (PR #68): no volver
// a un <select> nativo ni a texto de 16 px.

import { useRouter, useSearchParams } from "next/navigation"
import { useCallback, useEffect, useRef, useState } from "react"
import Select from "@/components/shared/Select"
import { STATUS_FILTERS, type PatientTab, type StatusFilterValue } from "@/lib/patient-list-rules"

type Clinic = { id: string; name: string }

interface PatientsFiltersProps {
  tab: PatientTab
  mineTotal: number
  sharedTotal: number
  query: string
  clinics: Clinic[]
  /** Cuántos pacientes hay por estado con la búsqueda y la clínica puestas. */
  statusCounts: Record<StatusFilterValue, number>
  /** Sin pacientes que filtrar: solo quedan las pestañas. */
  hideFilters: boolean
}

const SEARCH_DELAY_MS = 300

export default function PatientsFilters({
  tab,
  mineTotal,
  sharedTotal,
  query,
  clinics,
  statusCounts,
  hideFilters,
}: PatientsFiltersProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // El texto del buscador sigue a la URL (por ejemplo, al limpiar los filtros o buscar desde la
  // barra de arriba), sin pisar lo que se está escribiendo.
  const [text, setText] = useState(query)
  const [seenQuery, setSeenQuery] = useState(query)
  const [pushedQuery, setPushedQuery] = useState(query)
  if (query !== seenQuery) {
    setSeenQuery(query)
    if (query !== pushedQuery) {
      setText(query)
      setPushedQuery(query)
    }
  }

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])

  const currentClinic = searchParams.get("clinic") ?? ""
  const currentStatus = (searchParams.get("status") ?? "") as StatusFilterValue

  const go = useCallback(
    (changes: Record<string, string>, replace = false) => {
      const params = new URLSearchParams(searchParams.toString())
      for (const [key, value] of Object.entries(changes)) {
        if (value) params.set(key, value)
        else params.delete(key)
      }
      params.delete("page")
      const qs = params.toString()
      const url = qs ? `/patients?${qs}` : "/patients"
      if (replace) router.replace(url)
      else router.push(url)
    },
    [router, searchParams]
  )

  function onSearch(value: string) {
    setText(value)
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      const next = value.trim()
      setPushedQuery(next)
      go({ search: next }, true)
    }, SEARCH_DELAY_MS)
  }

  const tabs: { id: PatientTab; label: string; short?: string; count: number }[] = [
    { id: "mine", label: "Mis pacientes", count: mineTotal },
    { id: "shared", label: "Compartidos conmigo", short: "Compartidos", count: sharedTotal },
  ]

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3 px-3.5 pt-3.5 sm:px-5 sm:pt-4">
        <div role="tablist" aria-label="Qué pacientes ver" className="flex w-full gap-1 rounded-2xl bg-surface-container-low p-1 md:inline-flex md:w-auto">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              onClick={() => tab !== t.id && go({ view: t.id === "shared" ? "shared" : "" })}
              className={`flex h-11 flex-1 items-center justify-center gap-2 rounded-xl px-3 text-sm font-semibold transition-colors md:flex-none md:px-4 ${
                tab === t.id
                  ? "bg-surface-container-lowest text-on-surface shadow-sm"
                  : "text-secondary hover:text-on-surface"
              }`}
            >
              {t.short ? (
                <span>
                  <span className="md:hidden">{t.short}</span>
                  <span className="hidden md:inline">{t.label}</span>
                </span>
              ) : (
                t.label
              )}
              <span className="rounded-full bg-primary-fixed px-2 py-0.5 text-xs font-semibold text-primary">{t.count}</span>
            </button>
          ))}
        </div>
      </div>

      {!hideFilters && (
        <>
          <div className="flex flex-wrap items-center gap-2.5 px-3.5 pt-3 sm:px-5 sm:pt-3.5">
            <label className="flex h-11 min-w-0 flex-1 basis-full items-center gap-2 rounded-2xl bg-surface-container-low px-4 focus-within:ring-2 focus-within:ring-primary sm:basis-64">
              <span aria-hidden="true" className="material-symbols-outlined text-xl text-secondary">search</span>
              <input
                type="search"
                aria-label="Buscar pacientes"
                placeholder="Nombre, cédula o correo"
                autoComplete="off"
                value={text}
                onChange={(e) => onSearch(e.target.value)}
                className="min-w-0 flex-1 bg-transparent text-base text-on-surface outline-none placeholder:text-outline"
              />
            </label>
            <div className="w-full md:w-72">
              <Select
                id="patients-clinic-filter"
                ariaLabel="Filtrar por clínica"
                value={currentClinic}
                onChange={(v) => go({ clinic: v })}
                searchable={clinics.length > 8}
                searchPlaceholder="Buscar clínica"
                compact
                className={`h-11 w-full rounded-xl border px-3 outline-none focus:ring-2 focus:ring-primary/20 ${
                  currentClinic
                    ? "border-primary bg-surface-container-low text-primary"
                    : "border-outline-variant/40 bg-surface-container-lowest text-on-surface"
                }`}
                options={[
                  { value: "", label: "Todas las clínicas" },
                  ...clinics.map((clinic) => ({ value: clinic.id, label: clinic.name })),
                ]}
              />
            </div>
          </div>

          <div className="px-3.5 pb-1 pt-3 sm:px-5">
            <div role="group" aria-label="Filtrar por estado" className="-mx-3.5 flex gap-2 overflow-x-auto px-3.5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
              {STATUS_FILTERS.map((f) => {
                const on = currentStatus === f.value
                return (
                  <button
                    key={f.value || "all"}
                    type="button"
                    aria-pressed={on}
                    onClick={() => go({ status: f.value })}
                    className={`inline-flex h-11 shrink-0 items-center gap-2 rounded-xl border-2 pl-3.5 pr-2 text-sm font-semibold transition-colors ${
                      on
                        ? "border-sidebar bg-sidebar text-on-primary"
                        : "border-outline-variant/40 bg-surface-container-lowest text-on-surface hover:border-primary/40 hover:bg-surface-container-low hover:text-primary"
                    }`}
                  >
                    {f.label}
                    <span
                      className={`grid h-6 min-w-6 place-items-center rounded-lg px-1.5 text-xs ${
                        on ? "bg-on-primary/15 text-on-primary" : "bg-surface-container text-secondary"
                      }`}
                    >
                      {statusCounts[f.value]}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>
        </>
      )}
    </>
  )
}
