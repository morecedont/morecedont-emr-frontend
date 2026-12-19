"use client"

import DatePicker from "@/components/shared/DatePicker"
import RequiredMark from "@/components/shared/RequiredMark"
import { useState, useTransition, useCallback } from "react"
import { useRouter } from "next/navigation"
import { saveEndodontics, type EndodonticData, type EndoSession } from "@/lib/actions/patients"
import CanalRow from "@/components/shared/CanalRow"
import FileInstrumentation from "@/components/shared/FileInstrumentation"
import Select from "@/components/shared/Select"
import { type CanalEntry, IRRIGATION_PROTOCOLS, SEALER_CEMENT_GROUPS, SEALER_CEMENT_OPTIONS } from "@/lib/constants/endodontics"

const inputCls =
  "w-full text-base bg-white border border-outline-variant/40 rounded-lg px-4 py-3 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all placeholder:text-outline/50"
const labelCls = "block text-sm font-semibold text-on-surface-variant mb-1.5"
const selectCls =
  "w-full text-base bg-white border border-outline-variant/40 rounded-lg px-4 py-3 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all appearance-none"

const ENDO_ACTIVITIES = [
  { value: "opening", label: "Apertura" },
  { value: "biopulpectomy", label: "Biopulpectomía" },
  { value: "necropulpectomy", label: "Necropulpectomía" },
  { value: "conductometry", label: "Conductometría" },
  { value: "instrumentation", label: "Instrumentación" },
  { value: "medication", label: "Medicación" },
  { value: "conometry", label: "Conometría" },
  { value: "obturation", label: "Obturación" },
  { value: "coronal_sealing", label: "Sellado coronal" },
  { value: "postop_control", label: "Control post-op" },
  { value: "distance_control", label: "Control a distancia" },
]

function Radio({
  name, value, current, label, onChange,
}: { name: string; value: string; current: string; label: string; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center gap-2 cursor-pointer">
      <input
        type="radio"
        name={name}
        value={value}
        checked={current === value}
        onChange={() => onChange(value)}
        className="text-sidebar-active focus:ring-sidebar-active/20"
      />
      <span className="text-sm text-on-surface">{label}</span>
    </label>
  )
}

function CheckboxOption({
  value, current, label, onChange,
}: { value: string; current: string[]; label: string; onChange: (v: string) => void }) {
  return (
    <label className="flex items-center gap-2 cursor-pointer">
      <input
        type="checkbox"
        checked={current.includes(value)}
        onChange={() => onChange(value)}
        className="text-sidebar-active focus:ring-sidebar-active/20"
      />
      <span className="text-sm text-on-surface">{label}</span>
    </label>
  )
}

function FieldGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs font-bold text-secondary uppercase tracking-widest mb-2">{label}</p>
      {children}
    </div>
  )
}

export type InitialEndoData = {
  toothNumber?: number | null
  painType?: string | null
  painIntensity?: number | null
  painQuality?: string | null
  painRelief?: string[] | null
  percussionVertical?: string | null
  percussionHorizontal?: string | null
  palpationApical?: string | null
  palpationGum?: string | null
  mobilityGrade?: string | null
  thermalTests?: string | null
  pulpChamber?: string | null
  canals?: string | null
  periapicalZone?: string | null
  pulpDiagnosis?: string | null
  periapicalDiagnosis?: string | null
  canalName?: string | null
  canalReference?: string | null
  canalLength?: string | null
  irrigationProtocols?: string[] | null
  instrumentation?: string[]
  obturation?: string | null
  sealerCement?: string | null
  sessions?: Array<{ date: string; activities: string[]; notes: string }>
  endodontic_canals?: CanalEntry[]
  file_initial?: string | null
  file_final?: string | null
  file_length?: number | null
  file_notes?: string | null
}

interface Step5Props {
  medicalHistoryId: string
  patientId: string
  initialData?: InitialEndoData
  onSaveAndExit?: () => void
  onNext: () => void
  onBack: () => void
  onSkip: () => void
}

export default function Step5Endodontics({ medicalHistoryId, patientId, initialData, onSaveAndExit, onNext, onBack, onSkip }: Step5Props) {
  const router = useRouter()
  const [toothNumber, setToothNumber] = useState(initialData?.toothNumber?.toString() ?? "")
  const [painType, setPainType] = useState(initialData?.painType ?? "")
  const [painIntensity, setPainIntensity] = useState(initialData?.painIntensity ?? 5)
  const [painQuality, setPainQuality] = useState(initialData?.painQuality ?? "")
  const [painRelief, setPainRelief] = useState<string[]>(initialData?.painRelief ?? [])
  const [percV, setPercV] = useState(initialData?.percussionVertical ?? "")
  const [percH, setPercH] = useState(initialData?.percussionHorizontal ?? "")
  const [palA, setPalA] = useState(initialData?.palpationApical ?? "")
  const [palG, setPalG] = useState(initialData?.palpationGum ?? "")
  const [mobility, setMobility] = useState(initialData?.mobilityGrade ?? "")
  const [thermalTests, setThermalTests] = useState(initialData?.thermalTests ?? "")
  const [pulpChamber, setPulpChamber] = useState(initialData?.pulpChamber ?? "")
  const [canals, setCanals] = useState(initialData?.canals ?? "")
  const [periapical, setPeriapical] = useState(initialData?.periapicalZone ?? "")
  const [pulpDx, setPulpDx] = useState(initialData?.pulpDiagnosis ?? "")
  const [periapicalDx, setPeriapicalDx] = useState(initialData?.periapicalDiagnosis ?? "")
  const [canalEntries, setCanalEntries] = useState<CanalEntry[]>(() => initialData?.endodontic_canals ?? [])
  const [irrigationProtocols, setIrrigationProtocols] = useState<string[]>(
    initialData?.irrigationProtocols ?? []
  )
  const [irrigationWarning, setIrrigationWarning] = useState<string | null>(null)

  function toggleProtocol(protocol: string) {
    setIrrigationProtocols((prev) => {
      const updated = prev.includes(protocol)
        ? prev.filter((p) => p !== protocol)
        : [...prev, protocol]

      const hasNaOCl = updated.some(p => p.startsWith("NaOCl"))
      const hasCHX = updated.includes("CHX 2%")
      const hasEDTA = updated.includes("EDTA 17%")
      const hasSaline = updated.some(p => p.startsWith("Solución fisiológica"))
      const hasAcidoCitrico = updated.some(p => p.startsWith("Ácido cítrico"))

      if (hasNaOCl && hasCHX && !hasSaline && !hasEDTA && !hasAcidoCitrico) {
        setIrrigationWarning(
          "NaOCl y CHX no deben usarse en secuencia directa. Agregar Solución fisiológica o EDTA como enjuague intermedio para evitar precipitado (PCA)."
        )
      } else {
        setIrrigationWarning(null)
      }

      return updated
    })
  }
  function togglePainRelief(value: string) {
    setPainRelief((prev) => prev.includes(value) ? prev.filter((v) => v !== value) : [...prev, value])
  }

  const [openActivityIndex, setOpenActivityIndex] = useState<number | null>(null)

  const [instrumentationTypes, setInstrumentationTypes] = useState<string[]>(
    initialData?.instrumentation ?? []
  )
  const [fileInitial, setFileInitial] = useState<string | null>(initialData?.file_initial ?? null)
  const [fileFinal, setFileFinal] = useState<string | null>(initialData?.file_final ?? null)
  const [fileLength, setFileLength] = useState<number | null>(
    initialData?.file_length ? parseFloat(String(initialData.file_length)) : null
  )
  const [fileNotes, setFileNotes] = useState<string>(initialData?.file_notes ?? "")
  const [obturation, setObturation] = useState(initialData?.obturation ?? "")
  const [sealerCement, setSealerCement] = useState(initialData?.sealerCement ?? "")
  const [sealerOpen, setSealerOpen] = useState(false)
  const [sealerSearch, setSealerSearch] = useState("")
  const [sessions, setSessions] = useState<EndoSession[]>(
    initialData?.sessions?.length
      ? initialData.sessions
      : [{ date: "", activities: [], notes: "" }]
  )
  const [serverError, setServerError] = useState<string | null>(null)
  const [isSaving, startSaving] = useTransition()
  const [isSavingFields, startSavingFields] = useTransition()
  const [fieldsSaved, setFieldsSaved] = useState(false)

  function addCanalEntry() {
    setCanalEntries((prev) => [...prev, { canal_code: "", canal_label: "", reference: "", length_mm: null, notes: "" }])
  }

  function updateCanalEntry(index: number, field: keyof CanalEntry, value: string | number | null) {
    setCanalEntries((prev) => prev.map((c, i) => i === index ? { ...c, [field]: value } : c))
  }

  function removeCanalEntry(index: number) {
    setCanalEntries((prev) => prev.filter((_, i) => i !== index))
  }

  function addSession() {
    setSessions((prev) => [...prev, { date: "", activities: [], notes: "" }])
  }

  function updateSession(i: number, field: keyof EndoSession, value: string | string[]) {
    setSessions((prev) => prev.map((s, idx) => idx === i ? { ...s, [field]: value } : s))
  }

  function removeSession(i: number) {
    setSessions((prev) => prev.filter((_, idx) => idx !== i))
  }

  function buildData(): EndodonticData {
    return {
      toothNumber: parseInt(toothNumber) || 0,
      painType: painType || null,
      painIntensity,
      painQuality: painQuality || null,
      painRelief,
      percussionVertical: percV || null,
      percussionHorizontal: percH || null,
      palpationApical: palA || null,
      palpationGum: palG || null,
      mobilityGrade: mobility || null,
      thermalTests,
      pulpChamber: pulpChamber || null,
      canals: canals || null,
      periapicalZone: periapical || null,
      pulpDiagnosis: pulpDx,
      periapicalDiagnosis: periapicalDx,
      canalName: "",
      canalReference: "",
      canalLength: "",
      irrigationProtocols,
      instrumentation: instrumentationTypes,
      obturation: obturation || null,
      sealerCement: sealerCement || null,
      file_initial: fileInitial,
      file_final: fileFinal,
      file_length: fileLength,
      file_notes: fileNotes || null,
    }
  }

  const doSave = useCallback(() => {
    return saveEndodontics(medicalHistoryId, buildData(), sessions, canalEntries)
  }, [medicalHistoryId, sessions, canalEntries, toothNumber, painType, painIntensity, painQuality, painRelief, percV, percH, palA, palG, mobility, thermalTests, pulpChamber, canals, periapical, pulpDx, periapicalDx, irrigationProtocols, instrumentationTypes, fileInitial, fileFinal, fileLength, fileNotes, obturation, sealerCement]) // eslint-disable-line react-hooks/exhaustive-deps

  function handleSaveFields() {
    setServerError(null)
    startSavingFields(async () => {
      const result = await doSave()
      if (result.error) { setServerError(result.error); return }
      setFieldsSaved(true)
      setTimeout(() => setFieldsSaved(false), 2500)
    })
  }

  function handleNext() {
    if (!toothNumber) return
    setServerError(null)
    startSaving(async () => {
      const result = await saveEndodontics(medicalHistoryId, buildData(), sessions, canalEntries)
      if (result.error) { setServerError(result.error); return }
      onNext()
    })
  }

  function handleSaveAndExit() {
    const exitFn = onSaveAndExit ?? (() => router.push(`/patients/${patientId}`))
    if (!toothNumber) { exitFn(); return }
    setServerError(null)
    startSaving(async () => {
      await saveEndodontics(medicalHistoryId, buildData(), sessions, canalEntries)
      exitFn()
    })
  }

  const IRRIGATION_GROUPS = [
    {
      label: "Hipoclorito de sodio",
      protocols: ["NaOCl 5.25%", "NaOCl 3%", "NaOCl 2.5%", "NaOCl 0.5%"],
    },
    {
      label: "Quelantes",
      protocols: ["EDTA 17%", "Ácido cítrico 10%", "Ácido cítrico 25%", "Ácido cítrico 50%"],
    },
    {
      label: "Antimicrobianos",
      protocols: ["CHX 2%"],
    },
    {
      label: "Ozono",
      protocols: ["Agua ozonizada 60 µg/ml", "Agua ozonizada 120 µg/ml", "Gas de ozono 60 µg/ml"],
    },
    {
      label: "Soluciones y coadyuvantes",
      protocols: [
        "Solución fisiológica 0.9%",
        "Solución fisiológica + azul de metileno (0.9% + 0.01%)",
        "Láser (diodo)",
      ],
    },
  ]

  const sectionCard = "bg-surface-container-low rounded-xl p-5 space-y-4"

  const SaveFieldsBtn = (
    <button
      type="button"
      onClick={handleSaveFields}
      disabled={isSavingFields || isSaving}
      className="h-8 px-3 flex items-center gap-1.5 text-xs font-semibold rounded-lg transition-all disabled:opacity-60 disabled:cursor-not-allowed bg-sidebar-active/10 text-sidebar-active border border-sidebar-active/20 hover:bg-sidebar-active/20"
    >
      {isSavingFields ? (
        <><span className="material-symbols-outlined text-[14px]">sync</span>Guardando...</>
      ) : fieldsSaved ? (
        <><span className="material-symbols-outlined text-[14px]">check_circle</span>Guardado</>
      ) : (
        <><span className="material-symbols-outlined text-[14px]">save</span>Guardar</>
      )}
    </button>
  )

  return (
    <div className="bg-white rounded-xl shadow-sm border border-outline-variant/10 overflow-hidden">
      <div className="p-6 sm:p-8 border-b border-surface-container flex items-start justify-between gap-4">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold text-on-surface tracking-tight">Endodoncia</h2>
          <p className="text-secondary mt-1 text-sm">Registro del tratamiento endodóntico por pieza dental.</p>
        </div>
        <button
          type="button"
          onClick={onSkip}
          className="text-sm text-secondary hover:text-on-surface underline shrink-0"
        >
          Omitir este paso
        </button>
      </div>

      <div className="p-6 sm:p-8 space-y-6">
        {/* Tooth number */}
        <div className="max-w-xs">
          <label className={labelCls}>
            Número de pieza dental <RequiredMark />
          </label>
          <input
            type="number"
            value={toothNumber}
            onChange={(e) => setToothNumber(e.target.value)}
            placeholder="ej. 36"
            min={11}
            max={48}
            className={inputCls}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {/* Anamnesis */}
          <div className={sectionCard}>
            <h3 className="font-bold text-on-surface">Anamnesis</h3>
            <FieldGroup label="Tipo de dolor">
              <div className="flex gap-4">
                <Radio name="painType" value="spontaneous" current={painType} label="Espontáneo" onChange={setPainType} />
                <Radio name="painType" value="provoked" current={painType} label="Provocado" onChange={setPainType} />
              </div>
            </FieldGroup>
            <FieldGroup label={`Intensidad: ${painIntensity}/10`}>
              <input
                type="range"
                min={1}
                max={10}
                value={painIntensity}
                onChange={(e) => setPainIntensity(parseInt(e.target.value))}
                className="w-full accent-sidebar-active"
              />
            </FieldGroup>
            <FieldGroup label="Calidad">
              <div className="flex gap-3 flex-wrap">
                <Radio name="pq" value="acute" current={painQuality} label="Agudo" onChange={setPainQuality} />
                <Radio name="pq" value="dull" current={painQuality} label="Sordo" onChange={setPainQuality} />
                <Radio name="pq" value="pulsating" current={painQuality} label="Pulsátil" onChange={setPainQuality} />
              </div>
            </FieldGroup>
            <FieldGroup label="Alivio con">
              <div className="flex gap-3 flex-wrap">
                <CheckboxOption value="cold" current={painRelief} label="Frío" onChange={togglePainRelief} />
                <CheckboxOption value="heat" current={painRelief} label="Calor" onChange={togglePainRelief} />
                <CheckboxOption value="sweet" current={painRelief} label="Dulce" onChange={togglePainRelief} />
                <CheckboxOption value="analgesics" current={painRelief} label="Analgésicos" onChange={togglePainRelief} />
              </div>
            </FieldGroup>
          </div>

          {/* Clinical exam */}
          <div className={sectionCard}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-on-surface">Examen clínico</h3>
              {SaveFieldsBtn}
            </div>
            <FieldGroup label="Percusión vertical">
              <div className="flex gap-4">
                <Radio name="percV" value="positive" current={percV} label="+" onChange={setPercV} />
                <Radio name="percV" value="negative" current={percV} label="-" onChange={setPercV} />
              </div>
            </FieldGroup>
            <FieldGroup label="Percusión horizontal">
              <div className="flex gap-4">
                <Radio name="percH" value="positive" current={percH} label="+" onChange={setPercH} />
                <Radio name="percH" value="negative" current={percH} label="-" onChange={setPercH} />
              </div>
            </FieldGroup>
            <FieldGroup label="Palpación apical">
              <div className="flex gap-4">
                <Radio name="palA" value="positive" current={palA} label="+" onChange={setPalA} />
                <Radio name="palA" value="negative" current={palA} label="-" onChange={setPalA} />
              </div>
            </FieldGroup>
            <FieldGroup label="Palpación encía">
              <div className="flex gap-4">
                <Radio name="palG" value="positive" current={palG} label="+" onChange={setPalG} />
                <Radio name="palG" value="negative" current={palG} label="-" onChange={setPalG} />
              </div>
            </FieldGroup>
            <FieldGroup label="Movilidad">
              <div className="flex gap-3">
                <Radio name="mob" value="grade_1" current={mobility} label="Grado I" onChange={setMobility} />
                <Radio name="mob" value="grade_2" current={mobility} label="Grado II" onChange={setMobility} />
                <Radio name="mob" value="grade_3" current={mobility} label="Grado III" onChange={setMobility} />
              </div>
            </FieldGroup>
            <div>
              <label className={labelCls}>Pruebas térmicas</label>
              <input type="text" value={thermalTests} onChange={(e) => setThermalTests(e.target.value)} className={inputCls} />
            </div>
          </div>

          {/* Radiographic exam */}
          <div className={sectionCard}>
            <h3 className="font-bold text-on-surface">Examen radiográfico</h3>
            <div>
              <label htmlFor="endo-pulp-chamber" className={labelCls}>Cámara pulpar</label>
              <Select
                id="endo-pulp-chamber"
                value={pulpChamber}
                onChange={setPulpChamber}
                className={selectCls}
                options={[
                  { value: "", label: "Seleccionar" },
                  { value: "normal", label: "Normal" },
                  { value: "calcified", label: "Calcificada" },
                  { value: "open", label: "Abierta" },
                ]}
              />
            </div>
            <div>
              <label htmlFor="endo-canals" className={labelCls}>Conductos</label>
              <Select
                id="endo-canals"
                value={canals}
                onChange={setCanals}
                className={selectCls}
                options={[
                  { value: "", label: "Seleccionar" },
                  { value: "visible", label: "Visibles" },
                  { value: "atretic", label: "Atrésicos" },
                  { value: "curvature", label: "Curvatura" },
                ]}
              />
            </div>
            <div>
              <label htmlFor="endo-periapical" className={labelCls}>Zona periapical</label>
              <Select
                id="endo-periapical"
                value={periapical}
                onChange={setPeriapical}
                className={selectCls}
                options={[
                  { value: "", label: "Seleccionar" },
                  { value: "radiolucency", label: "Radiolucidez" },
                  { value: "thickened_lp", label: "L.P. Engrosado" },
                ]}
              />
            </div>
          </div>

          {/* Diagnosis */}
          <div className={sectionCard}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-on-surface">Diagnóstico</h3>
              {SaveFieldsBtn}
            </div>
            <div>
              <label className={labelCls}>Pulpar</label>
              <input type="text" value={pulpDx} onChange={(e) => setPulpDx(e.target.value)} className={inputCls} />
            </div>
            <div>
              <label className={labelCls}>Periapical</label>
              <input type="text" value={periapicalDx} onChange={(e) => setPeriapicalDx(e.target.value)} className={inputCls} />
            </div>
          </div>

          {/* Conductometry — multi-canal */}
          <div className="col-span-1 md:col-span-2 bg-surface-container-low rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-on-surface">Conductometría (LR)</h3>
            </div>

            {canalEntries.length === 0 ? (
              <button
                type="button"
                onClick={addCanalEntry}
                className="w-full py-8 border-2 border-dashed border-outline-variant/40 rounded-xl flex flex-col items-center gap-2 text-secondary hover:border-sidebar-active/40 hover:text-sidebar-active transition-colors"
              >
                <span className="material-symbols-outlined text-3xl">add_circle</span>
                <span className="text-sm font-semibold">Agregar primer conducto</span>
              </button>
            ) : (
              <>
                <div className="space-y-3">
                  {canalEntries.map((canal, i) => (
                    <CanalRow
                      key={i}
                      canal={canal}
                      index={i}
                      onChange={updateCanalEntry}
                      onRemove={removeCanalEntry}
                    />
                  ))}
                </div>

                {/* Summary stats */}
                {(() => {
                  const withLen = canalEntries.filter((c) => c.length_mm !== null)
                  const avg = withLen.length > 0
                    ? (withLen.reduce((s, c) => s + c.length_mm!, 0) / withLen.length).toFixed(1)
                    : null
                  const min = withLen.length > 0 ? Math.min(...withLen.map((c) => c.length_mm!)) : null
                  const max = withLen.length > 0 ? Math.max(...withLen.map((c) => c.length_mm!)) : null
                  return (
                    <div className="bg-primary/5 border border-primary/10 rounded-lg px-4 py-2.5 text-xs text-secondary flex flex-wrap gap-x-4 gap-y-1">
                      <span>Total: <strong className="text-on-surface">{canalEntries.length}</strong></span>
                      {avg && <span>Promedio: <strong className="text-on-surface">{avg} mm</strong></span>}
                      {min !== null && <span>Mín: <strong className="text-on-surface">{min} mm</strong></span>}
                      {max !== null && <span>Máx: <strong className="text-on-surface">{max} mm</strong></span>}
                    </div>
                  )
                })()}

                <button
                  type="button"
                  onClick={addCanalEntry}
                  className="w-full md:w-auto h-9 px-4 flex items-center justify-center gap-2 text-sm font-semibold text-sidebar-active border border-sidebar-active/30 rounded-lg hover:bg-sidebar-active/5 transition-colors"
                >
                  <span className="material-symbols-outlined text-[16px]">add</span>
                  Agregar otro conducto
                </button>
              </>
            )}
          </div>

          {/* Biomechanical preparation */}
          <FileInstrumentation
            instrumentationTypes={instrumentationTypes}
            fileInitial={fileInitial}
            fileFinal={fileFinal}
            fileLength={fileLength}
            fileNotes={fileNotes}
            onInstrumentationChange={(v) =>
              setInstrumentationTypes((prev) =>
                prev.includes(v) ? prev.filter((x) => x !== v) : [...prev, v]
              )
            }
            onFileInitialChange={setFileInitial}
            onFileFinalChange={setFileFinal}
            onFileLengthChange={setFileLength}
            onFileNotesChange={setFileNotes}
          />

          {/* Protocol */}
          <div className={sectionCard}>
            <h3 className="font-bold text-on-surface">Protocolo</h3>
            <div>
              <label className={labelCls}>Irrigantes</label>
              {irrigationWarning && (
                <div className="mb-3 p-3 rounded-lg bg-warning-surface border border-warning-border text-sm text-on-warning-surface">
                  ⚠️ {irrigationWarning}
                </div>
              )}
              {IRRIGATION_GROUPS.map((group) => (
                <div key={group.label} className="mb-4">
                  <p className="text-xs font-semibold text-on-surface/50 uppercase tracking-wide mb-2">
                    {group.label}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {group.protocols.map((protocol) => {
                      const selected = irrigationProtocols.includes(protocol)
                      return (
                        <button
                          key={protocol}
                          type="button"
                          onClick={() => toggleProtocol(protocol)}
                          aria-pressed={selected}
                          className={`min-h-11 px-4 rounded-full text-sm font-semibold border transition-colors ${
                            selected
                              ? "bg-sidebar-active text-white border-sidebar-active"
                              : "bg-white text-on-surface border-outline-variant/40 hover:bg-surface-container-low"
                          }`}
                        >
                          {protocol}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
            <div>
              <label htmlFor="endo-obturation" className={labelCls}>Obturación</label>
              <Select
                id="endo-obturation"
                value={obturation}
                onChange={setObturation}
                className={selectCls}
                options={[
                  { value: "", label: "Seleccionar" },
                  { value: "lateral_condensation", label: "Condensación Lateral" },
                  { value: "thermoplastic", label: "Termoplástica" },
                ]}
              />
            </div>

            {/* Cemento sellador (material) — distinto de la técnica de obturación */}
            <div>
              <label className={labelCls}>Cemento sellador</label>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => { setSealerOpen((o) => !o); setSealerSearch("") }}
                  className="w-full text-base bg-white border border-outline-variant/40 rounded-lg px-4 py-3 flex items-center justify-between gap-2 outline-none transition-all focus:ring-2 focus:ring-primary/20 focus:border-primary"
                >
                  <span className={`flex items-center gap-2 min-w-0 ${sealerCement ? "text-on-surface" : "text-outline/50"}`}>
                    {sealerCement ? (
                      <>
                        <span className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-semibold ${SEALER_CEMENT_OPTIONS.find((o) => o.value === sealerCement)?.badgeColor ?? "bg-cat-teal-surface text-cat-teal"}`}>
                          {SEALER_CEMENT_OPTIONS.find((o) => o.value === sealerCement)?.family ?? "Sellador"}
                        </span>
                        <span className="truncate">
                          {SEALER_CEMENT_OPTIONS.find((o) => o.value === sealerCement)?.brand ?? sealerCement}
                        </span>
                      </>
                    ) : (
                      "Seleccionar cemento sellador"
                    )}
                  </span>
                  <span className="material-symbols-outlined text-[18px] text-secondary shrink-0">
                    {sealerOpen ? "expand_less" : "expand_more"}
                  </span>
                </button>

                {sealerOpen && (
                  <div className="absolute z-20 top-full left-0 right-0 mt-1 bg-white border border-outline-variant/40 rounded-lg shadow-lg overflow-hidden">
                    <div className="p-2 border-b border-outline-variant/20">
                      <input
                        type="text"
                        value={sealerSearch}
                        onChange={(e) => setSealerSearch(e.target.value)}
                        placeholder="Buscar marca o familia..."
                        autoFocus
                        className="w-full text-base bg-surface-container-low border border-outline-variant/40 rounded-lg px-3 py-2 outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary"
                      />
                    </div>
                    <div className="max-h-64 overflow-y-auto py-1">
                      {sealerCement && (
                        <button
                          type="button"
                          onClick={() => { setSealerCement(""); setSealerOpen(false) }}
                          className="w-full text-left px-4 py-2 text-sm text-secondary hover:bg-surface-container-low transition-colors"
                        >
                          Ninguno (limpiar selección)
                        </button>
                      )}
                      {(() => {
                        const q = sealerSearch.trim().toLowerCase()
                        const groups = SEALER_CEMENT_GROUPS
                          .map((g) => ({
                            g,
                            brands: g.brands.filter(
                              (b) => !q || b.toLowerCase().includes(q) || g.family.toLowerCase().includes(q)
                            ),
                          }))
                          .filter((x) => x.brands.length > 0)
                        if (groups.length === 0) {
                          return <p className="px-4 py-3 text-sm text-secondary">Sin resultados</p>
                        }
                        return groups.map(({ g, brands }) => (
                          <div key={g.key} className="py-1">
                            <p className="px-4 pt-1 pb-1.5">
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold uppercase tracking-wide ${g.badgeColor}`}>
                                {g.family}
                              </span>
                            </p>
                            {brands.map((brand) => {
                              const value = `${g.family} (${brand})`
                              const selected = sealerCement === value
                              return (
                                <button
                                  key={value}
                                  type="button"
                                  onClick={() => { setSealerCement(value); setSealerOpen(false) }}
                                  className={`w-full flex items-center justify-between gap-2 px-4 py-2.5 text-left text-sm transition-colors ${
                                    selected ? "bg-sidebar-active/10 text-sidebar-active font-semibold" : "hover:bg-surface-container-low text-on-surface"
                                  }`}
                                >
                                  <span className="truncate">{brand}</span>
                                  {selected && <span className="material-symbols-outlined text-[18px] shrink-0">check</span>}
                                </button>
                              )
                            })}
                          </div>
                        ))
                      })()}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Chronogram / Sessions */}
        <div>
          <div className="flex items-center justify-between mb-4">
            <h3 className="font-bold text-on-surface">Cronograma de sesiones</h3>
            <button
              type="button"
              onClick={addSession}
              className="h-9 px-4 flex items-center gap-2 text-sm font-semibold text-sidebar-active border border-sidebar-active/30 rounded-lg hover:bg-sidebar-active/5 transition-colors"
            >
              <span className="material-symbols-outlined text-[16px]">add</span>
              Agregar sesión
            </button>
          </div>
          <div className="space-y-3">
            {sessions.map((s, i) => (
              <div key={i} className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 bg-surface-container-low rounded-xl">
                <div>
                  <label id={`session-date-${i}-label`} htmlFor={`session-date-${i}`} className={labelCls}>
                    Fecha
                  </label>
                  <DatePicker
                    id={`session-date-${i}`}
                    labelledBy={`session-date-${i}-label`}
                    value={s.date}
                    onChange={(v) => updateSession(i, "date", v)}
                    clearable
                  />
                </div>
                <div>
                  <label className={labelCls}>Actividades</label>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setOpenActivityIndex(openActivityIndex === i ? null : i)}
                      className="w-full text-base bg-white border border-outline-variant/40 rounded-lg px-4 py-3 flex items-center justify-between gap-2 outline-none transition-all focus:ring-2 focus:ring-primary/20 focus:border-primary"
                    >
                      <span className={`truncate text-left ${s.activities.length === 0 ? "text-outline/50" : "text-on-surface"}`}>
                        {s.activities.length === 0
                          ? "Seleccionar actividades"
                          : s.activities.map((v) => ENDO_ACTIVITIES.find((a) => a.value === v)?.label ?? v).join(", ")}
                      </span>
                      <span className="material-symbols-outlined text-[18px] text-secondary shrink-0">
                        {openActivityIndex === i ? "expand_less" : "expand_more"}
                      </span>
                    </button>
                    {openActivityIndex === i && (
                      <div className="absolute z-10 top-full left-0 right-0 mt-1 bg-white border border-outline-variant/40 rounded-lg shadow-lg overflow-hidden max-h-52 overflow-y-auto">
                        {ENDO_ACTIVITIES.map((a) => {
                          const checked = s.activities.includes(a.value)
                          return (
                            <label
                              key={a.value}
                              className={`flex items-center gap-3 px-4 py-2.5 cursor-pointer transition-colors ${
                                checked ? "bg-sidebar-active/10 text-sidebar-active" : "hover:bg-surface-container-low text-on-surface"
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => {
                                  const updated = checked
                                    ? s.activities.filter((v) => v !== a.value)
                                    : [...s.activities, a.value]
                                  updateSession(i, "activities", updated)
                                }}
                                className="text-sidebar-active focus:ring-sidebar-active/20 shrink-0"
                              />
                              <span className="text-sm">{a.label}</span>
                            </label>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </div>
                <div className="relative">
                  <label className={labelCls}>Notas</label>
                  <input type="text" value={s.notes} onChange={(e) => updateSession(i, "notes", e.target.value)} className={inputCls} />
                  {sessions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeSession(i)}
                      className="absolute top-0 right-0 text-error hover:text-error/70 text-xs font-bold"
                    >
                      Quitar
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        {serverError && (
          <p className="text-sm text-error bg-error-container/20 rounded-lg px-4 py-3">{serverError}</p>
        )}
      </div>

      {/* Actions */}
      <div className="px-6 sm:px-8 py-5 border-t border-surface-container flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <button type="button" onClick={onBack} className="h-11 px-6 flex items-center justify-center gap-2 text-secondary font-semibold hover:bg-surface-container rounded-lg transition-all">
          <span className="material-symbols-outlined text-lg">arrow_back</span>
          Atrás
        </button>
        <div className="flex flex-col sm:flex-row gap-3">
          <button type="button" onClick={handleSaveAndExit} disabled={isSaving} className="h-11 px-6 flex items-center justify-center gap-2 border border-outline-variant/30 text-secondary font-semibold rounded-lg hover:bg-surface-container transition-all disabled:opacity-60">
            Guardar y salir
          </button>
          <button type="button" onClick={handleNext} disabled={isSaving} className="h-11 px-8 flex items-center justify-center gap-2 bg-sidebar-active text-white font-bold rounded-lg shadow-lg shadow-blue-500/20 hover:bg-sidebar-active/90 transition-all disabled:opacity-60">
            {isSaving ? "Guardando..." : "Guardar y continuar"}
            <span className="material-symbols-outlined text-lg">arrow_forward</span>
          </button>
        </div>
      </div>
    </div>
  )
}
