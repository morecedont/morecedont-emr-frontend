"use client"

import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import { useState, useCallback, useEffect, useRef } from "react"
import Select from "@/components/shared/Select"

type Clinic = {
  id: string
  name: string
}

interface PatientsFiltersProps {
  clinics: Clinic[]
}

const STATUS_OPTIONS = [
  { value: "", label: "Todos" },
  { value: "active", label: "Activo" },
  { value: "first_visit", label: "Primera consulta" },
  { value: "inactive", label: "Inactivo" },
]

export default function PatientsFilters({ clinics }: PatientsFiltersProps) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [showStatusFilter, setShowStatusFilter] = useState(false)
  const statusRef = useRef<HTMLDivElement>(null)

  // Un solo menú abierto: "Más filtros" se cierra al tocar fuera (por ejemplo,
  // al abrir la lista de clínicas) o con Escape, igual que el Select.
  useEffect(() => {
    if (!showStatusFilter) return
    const onDown = (e: PointerEvent) => {
      if (!statusRef.current?.contains(e.target as Node)) setShowStatusFilter(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowStatusFilter(false)
    }
    document.addEventListener("pointerdown", onDown)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("pointerdown", onDown)
      document.removeEventListener("keydown", onKey)
    }
  }, [showStatusFilter])

  const currentClinic = searchParams.get("clinic") ?? ""
  const currentStatus = searchParams.get("status") ?? ""

  const updateParam = useCallback(
    (key: string, value: string) => {
      const params = new URLSearchParams(searchParams.toString())
      if (value) {
        params.set(key, value)
      } else {
        params.delete(key)
      }
      params.delete("page")
      router.push(`/patients?${params.toString()}`)
    },
    [router, searchParams]
  )

  return (
    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
      {/* Clinic filter */}
      <div className="flex-1 sm:flex-none sm:w-72">
        <Select
          id="patients-clinic-filter"
          ariaLabel="Filtrar por clínica"
          value={currentClinic}
          onChange={(v) => updateParam("clinic", v)}
          searchable={clinics.length > 8}
          searchPlaceholder="Buscar clínica"
          compact
          className="w-full h-11 px-3 bg-surface-container-lowest border border-outline-variant/30 rounded-lg text-on-surface outline-none focus:ring-2 focus:ring-primary/20"
          options={[
            { value: "", label: "Todas las clínicas" },
            ...clinics.map((clinic) => ({ value: clinic.id, label: clinic.name })),
          ]}
        />
      </div>

      {/* More filters */}
      <div ref={statusRef} className="relative">
        <button
          onClick={() => setShowStatusFilter((v) => !v)}
          className={`h-11 px-4 flex items-center gap-2 border rounded-lg text-sm font-medium transition-colors ${
            currentStatus
              ? "bg-primary/10 border-primary/30 text-primary"
              : "bg-white border-outline-variant/30 text-secondary hover:bg-surface-container"
          }`}
        >
          <span className="material-symbols-outlined text-[18px]">
            tune
          </span>
          Más filtros
          {currentStatus && (
            <span className="w-1.5 h-1.5 rounded-full bg-primary" />
          )}
        </button>

        {showStatusFilter && (
          <div className="absolute top-12 left-0 z-20 bg-white border border-outline-variant/20 rounded-xl shadow-lg p-2 w-44">
            <p className="text-[10px] font-bold text-secondary uppercase tracking-wider px-2 py-1">
              Estado
            </p>
            <div className="flex flex-col gap-0.5">
            {STATUS_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                onClick={() => {
                  updateParam("status", opt.value)
                  setShowStatusFilter(false)
                }}
                className={`w-full text-left px-3 py-2 text-sm rounded-lg transition-colors ${
                  currentStatus === opt.value
                    ? "bg-primary/10 text-primary font-semibold"
                    : "text-on-surface hover:bg-surface-container"
                }`}
              >
                {opt.label}
              </button>
            ))}
            </div>
          </div>
        )}
      </div>

      {/* Spacer */}
      <div className="hidden sm:block flex-1" />

      {/* New patient button */}
      <Link
        href="/patients/new"
        className="h-11 px-5 inline-flex items-center justify-center gap-2 bg-sidebar-active text-white text-sm font-semibold rounded-lg hover:bg-sidebar-active/90 transition-colors"
      >
        <span className="material-symbols-outlined text-[18px]">add</span>
        Nuevo paciente
      </Link>
    </div>
  )
}
