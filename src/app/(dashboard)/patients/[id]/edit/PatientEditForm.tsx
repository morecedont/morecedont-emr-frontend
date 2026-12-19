"use client"

import DatePicker from "@/components/shared/DatePicker"
import { venezuelaDate } from "@/lib/venezuela-time"
import RequiredMark from "@/components/shared/RequiredMark"
import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { updatePatient, type PatientUpdateData } from "@/lib/actions/patients"
import { GENDER_OPTIONS } from "@/lib/constants/patient"
import PatientEmailField from "@/components/shared/PatientEmailField"
import { resolvePatientEmail } from "@/lib/patient-email"
import Select from "@/components/shared/Select"
import { BLOOD_TYPES } from "@/lib/constants/patient"

const inputCls =
  "w-full text-base bg-white border border-outline-variant/40 rounded-lg px-4 py-3 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all placeholder:text-outline/50"
const labelCls = "block text-sm font-semibold text-on-surface-variant mb-1.5"
const selectCls =
  "w-full text-base bg-white border border-outline-variant/40 rounded-lg px-4 py-3 focus:ring-2 focus:ring-primary/20 focus:border-primary outline-none transition-all appearance-none"

interface PatientEditFormProps {
  patientId: string
  initialData: PatientUpdateData
}

export default function PatientEditForm({ patientId, initialData }: PatientEditFormProps) {
  const router = useRouter()
  const [form, setForm] = useState<PatientUpdateData>(initialData)
  const [serverError, setServerError] = useState<string | null>(null)
  const [emailError, setEmailError] = useState<string | null>(null)
  const [isSaving, startSaving] = useTransition()

  function handleChange(field: Exclude<keyof PatientUpdateData, "noEmail">, value: string) {
    setForm((prev) => ({ ...prev, [field]: value }))
  }

  function handleSave() {
    if (!form.fullName.trim()) {
      setServerError("El nombre completo es obligatorio.")
      return
    }
    const mail = resolvePatientEmail(form.email, form.noEmail)
    if ("error" in mail) {
      setEmailError(mail.error)
      return
    }
    setEmailError(null)
    setServerError(null)
    startSaving(async () => {
      const result = await updatePatient(patientId, form)
      if (result.error) {
        setServerError(result.error)
        return
      }
      router.push(`/patients/${patientId}`)
    })
  }

  return (
    <div>
      <div className="p-6 sm:p-8 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="md:col-span-2">
            <label className={labelCls}>
              Nombre completo <RequiredMark />
            </label>
            <input
              type="text"
              value={form.fullName}
              onChange={(e) => handleChange("fullName", e.target.value)}
              placeholder="Nombre completo"
              className={inputCls}
            />
          </div>

          <div>
            <label className={labelCls}>Cédula / ID</label>
            <input
              type="text"
              value={form.idNumber}
              onChange={(e) => handleChange("idNumber", e.target.value)}
              placeholder="Ej. V-12345678"
              className={inputCls}
            />
          </div>

          <div>
            <label id="dateOfBirth-label" htmlFor="dateOfBirth" className={labelCls}>
              Fecha de nacimiento
            </label>
            <DatePicker
              id="dateOfBirth"
              labelledBy="dateOfBirth-label"
              value={form.dateOfBirth}
              onChange={(v) => handleChange("dateOfBirth", v)}
              max={venezuelaDate()}
              clearable
            />
          </div>

          <div>
            <label htmlFor="edit-gender" className={labelCls}>Género</label>
            <Select
              id="edit-gender"
              value={form.gender}
              onChange={(v) => handleChange("gender", v)}
              className={selectCls}
              options={[
                { value: "", label: "Seleccionar" },
                ...GENDER_OPTIONS.map((g) => ({ value: g, label: g })),
                // Un valor viejo que no está en la lista se muestra igual, para no borrarlo al guardar.
                ...(form.gender && !(GENDER_OPTIONS as readonly string[]).includes(form.gender)
                  ? [{ value: form.gender, label: form.gender }]
                  : []),
              ]}
            />
          </div>

          <div>
            <label htmlFor="edit-blood-type" className={labelCls}>Tipo de sangre</label>
            <Select
              id="edit-blood-type"
              value={form.bloodType}
              onChange={(v) => handleChange("bloodType", v)}
              className={selectCls}
              options={[
                { value: "", label: "Seleccionar" },
                ...BLOOD_TYPES.map((t) => ({ value: t, label: t })),
              ]}
            />
          </div>

          <div>
            <label className={labelCls}>Ocupación / Profesión</label>
            <input
              type="text"
              value={form.occupation}
              onChange={(e) => handleChange("occupation", e.target.value)}
              placeholder="Ej. Médico, Ingeniero, Docente..."
              className={inputCls}
            />
          </div>

          <div>
            <label className={labelCls}>Teléfono</label>
            <input
              type="tel"
              value={form.phone}
              onChange={(e) => handleChange("phone", e.target.value)}
              placeholder="+58 412 000 0000"
              className={inputCls}
            />
          </div>

          <PatientEmailField
            id="patient-email"
            email={form.email}
            noEmail={form.noEmail}
            onEmailChange={(v) => {
              handleChange("email", v)
              setEmailError(null)
            }}
            onNoEmailChange={(v) => {
              setForm((prev) => ({ ...prev, noEmail: v }))
              setEmailError(null)
            }}
            error={emailError}
            labelClassName={labelCls}
            size="lg"
          />

          <div className="md:col-span-2">
            <label className={labelCls}>Dirección</label>
            <input
              type="text"
              value={form.address}
              onChange={(e) => handleChange("address", e.target.value)}
              placeholder="Dirección completa"
              className={inputCls}
            />
          </div>
        </div>

        {serverError && (
          <p className="text-sm text-error bg-error-container/20 rounded-lg px-4 py-3">{serverError}</p>
        )}
      </div>

      <div className="px-6 sm:px-8 py-5 border-t border-surface-container flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => router.push(`/patients/${patientId}`)}
          className="h-11 px-6 flex items-center justify-center gap-2 text-secondary font-semibold hover:bg-surface-container rounded-lg transition-all"
        >
          <span className="material-symbols-outlined text-lg">arrow_back</span>
          Cancelar
        </button>
        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving}
          className="h-11 px-8 flex items-center justify-center gap-2 bg-sidebar-active text-white font-bold rounded-lg shadow-lg shadow-blue-500/20 hover:bg-sidebar-active/90 transition-all disabled:opacity-60"
        >
          {isSaving ? "Guardando..." : "Guardar cambios"}
          <span className="material-symbols-outlined text-lg">check</span>
        </button>
      </div>
    </div>
  )
}
