"use client"

import { useState, useTransition } from "react"
import { searchDoctors } from "@/lib/actions/patients"
import { grantPatientAccess, revokePatientAccess } from "@/lib/actions/patient-access"
import Select from "@/components/shared/Select"

export type SharedAccessRow = {
  doctorId: string
  fullName: string
  specialty: string | null
  level: "view" | "edit"
}

type DoctorResult = { id: string; full_name: string; email: string; specialty: string | null }

const LEVEL_LABEL: Record<SharedAccessRow["level"], string> = {
  view: "Puede ver",
  edit: "Puede ver y editar",
}

function getInitials(name: string): string {
  return name.split(" ").map((n) => n[0]).slice(0, 2).join("").toUpperCase()
}

// Solo la ve el doctor actual del paciente: elige qué doctores ven (o ven y
// editan) todas las historias. Las acciones vuelven a validar todo en el servidor.
export default function SharedAccessCard({
  patientId,
  rows,
}: {
  patientId: string
  rows: SharedAccessRow[]
}) {
  const [adding, setAdding] = useState(false)
  const [query, setQuery] = useState("")
  const [results, setResults] = useState<DoctorResult[]>([])
  const [searched, setSearched] = useState(false)
  const [selected, setSelected] = useState<DoctorResult | null>(null)
  const [level, setLevel] = useState<SharedAccessRow["level"]>("view")
  const [error, setError] = useState<string | null>(null)
  const [isSearching, startSearch] = useTransition()
  const [isSaving, startSave] = useTransition()

  const sharedIds = new Set(rows.map((r) => r.doctorId))

  function handleSearch(value: string) {
    setQuery(value)
    setSelected(null)
    if (value.trim().length < 2) {
      setResults([])
      setSearched(false)
      return
    }
    startSearch(async () => {
      const doctors = await searchDoctors(value)
      setResults(doctors.filter((d) => !sharedIds.has(d.id)))
      setSearched(true)
    })
  }

  function resetForm() {
    setAdding(false)
    setQuery("")
    setResults([])
    setSearched(false)
    setSelected(null)
    setLevel("view")
  }

  function handleGrant() {
    if (!selected) return
    setError(null)
    startSave(async () => {
      const r = await grantPatientAccess(patientId, selected.id, level)
      if (r.error) setError(r.error)
      else resetForm()
    })
  }

  function handleChange(doctorId: string, newLevel: SharedAccessRow["level"]) {
    setError(null)
    startSave(async () => {
      const r = await grantPatientAccess(patientId, doctorId, newLevel)
      if (r.error) setError(r.error)
    })
  }

  function handleRevoke(doctorId: string) {
    setError(null)
    startSave(async () => {
      const r = await revokePatientAccess(patientId, doctorId)
      if (r.error) setError(r.error)
    })
  }

  return (
    <section
      aria-labelledby="shared-access-title"
      className="bg-white rounded-xl border border-outline-variant/10 p-5"
    >
      <div className="flex items-center justify-between gap-2 mb-1">
        <h3 id="shared-access-title" className="text-sm font-bold text-on-surface">
          Acceso compartido
        </h3>
        {!adding && (
          <button
            type="button"
            onClick={() => setAdding(true)}
            className="h-11 px-3 -mr-3 flex items-center gap-1 text-xs font-semibold text-sidebar-active rounded-lg hover:bg-surface-container-low transition-colors"
          >
            <span className="material-symbols-outlined text-[18px]">person_add</span>
            Compartir
          </button>
        )}
      </div>
      <p className="text-xs text-secondary mb-4">
        Otros doctores que pueden ver todas las historias de este paciente, o verlas y
        editarlas. No pueden traspasarlo, editar su ficha ni compartirlo.
      </p>

      {rows.length === 0 && !adding && (
        <p className="text-sm text-secondary">Nadie más tiene acceso.</p>
      )}

      {rows.length > 0 && (
        <ul className="space-y-3">
          {rows.map((row) => (
            <li key={row.doctorId} className="flex flex-col gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center font-bold text-xs shrink-0">
                  {getInitials(row.fullName)}
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-on-surface truncate">{row.fullName}</p>
                  {row.specialty && <p className="text-xs text-secondary truncate">{row.specialty}</p>}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <label className="sr-only" htmlFor={`level-${row.doctorId}`}>
                  Nivel de acceso de {row.fullName}
                </label>
                <div className="flex-1 min-w-0">
                  <Select
                    id={`level-${row.doctorId}`}
                    value={row.level}
                    disabled={isSaving}
                    onChange={(v) => handleChange(row.doctorId, v as SharedAccessRow["level"])}
                    className="w-full h-11 bg-surface-container-low rounded-lg px-3 border border-outline-variant/30 focus:ring-2 focus:ring-primary/20 focus:border-primary/40 outline-none disabled:opacity-50"
                    options={[
                      { value: "view", label: LEVEL_LABEL.view },
                      { value: "edit", label: LEVEL_LABEL.edit },
                    ]}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => handleRevoke(row.doctorId)}
                  disabled={isSaving}
                  aria-label={`Quitar el acceso de ${row.fullName}`}
                  className="h-11 w-11 flex items-center justify-center rounded-lg text-secondary hover:text-error hover:bg-error/8 transition-colors disabled:opacity-50 shrink-0"
                >
                  <span className="material-symbols-outlined text-[20px]">person_remove</span>
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {adding && (
        <div className={`space-y-3 ${rows.length > 0 ? "mt-5" : ""}`}>
          <div className="relative">
            <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-outline text-[18px] pointer-events-none">
              search
            </span>
            <input className="w-full h-11 text-base bg-surface-container-low rounded-lg pl-10 pr-3 border border-outline-variant/30 focus:ring-2 focus:ring-primary/20 focus:border-primary/40 outline-none" type="search" value={query} onChange={(e) => handleSearch(e.target.value)} placeholder="Buscar doctor por nombre o correo" aria-label="Buscar doctor por nombre o correo" />
          </div>

          {isSearching ? (
            <p className="text-sm text-secondary">Buscando...</p>
          ) : searched && results.length === 0 ? (
            <p className="text-sm text-secondary">No hay doctores activos con ese nombre o correo.</p>
          ) : (
            results.length > 0 && (
              <div className="space-y-1 max-h-48 overflow-y-auto">
                {results.map((doctor) => (
                  <button
                    key={doctor.id}
                    type="button"
                    onClick={() => setSelected(doctor)}
                    aria-pressed={selected?.id === doctor.id}
                    className={`w-full min-h-11 flex items-center gap-3 p-2 rounded-lg text-left transition-colors border ${
                      selected?.id === doctor.id
                        ? "bg-primary/10 border-primary/30"
                        : "border-transparent hover:bg-surface-container-low"
                    }`}
                  >
                    <div className="w-8 h-8 rounded-full bg-secondary-container text-on-secondary-container flex items-center justify-center font-bold text-xs shrink-0">
                      {getInitials(doctor.full_name)}
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-on-surface truncate">{doctor.full_name}</p>
                      <p className="text-xs text-secondary truncate">{doctor.specialty ?? doctor.email}</p>
                    </div>
                  </button>
                ))}
              </div>
            )
          )}

          {selected && (
            <fieldset className="space-y-2">
              <legend className="text-xs font-medium text-secondary mb-1">
                Qué puede hacer {selected.full_name}
              </legend>
              {(["view", "edit"] as const).map((l) => (
                <label key={l} className="flex items-start gap-2 min-h-11 cursor-pointer">
                  <input className="text-base mt-1 accent-sidebar-active w-4 h-4 shrink-0" type="radio" name="shared-level" value={l} checked={level === l} onChange={() => setLevel(l)} />
                  <span className="text-sm text-on-surface">
                    {LEVEL_LABEL[l]}
                    <span className="block text-xs text-secondary">
                      {l === "view"
                        ? "Ve la ficha, todas las historias y los archivos."
                        : "Además edita las historias, registra pagos y sube archivos."}
                    </span>
                  </span>
                </label>
              ))}
            </fieldset>
          )}

          <div className="flex gap-2">
            <button
              type="button"
              onClick={resetForm}
              className="flex-1 h-11 rounded-lg border border-outline-variant/30 text-sm font-semibold text-secondary hover:bg-surface-container transition-colors"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleGrant}
              disabled={!selected || isSaving}
              className="flex-1 h-11 rounded-lg bg-sidebar-active text-white text-sm font-semibold hover:bg-sidebar-active/90 transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
            >
              {isSaving ? "Guardando..." : "Dar acceso"}
            </button>
          </div>
        </div>
      )}

      {error && (
        <p role="alert" className="mt-3 text-xs text-error bg-error/8 rounded-lg px-3 py-2">
          {error}
        </p>
      )}
    </section>
  )
}
