"use client"

// El formulario del paciente, el mismo en Nuevo y en Editar: una sola página con
// Datos personales, Contacto y Contacto de emergencia. Las reglas están en
// src/lib/patient-form-rules.ts y la action las vuelve a comprobar.

import { useEffect, useRef, useState, useTransition, type FormEvent, type ReactNode } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import BackButton from "@/components/shared/BackButton"
import DatePicker from "@/components/shared/DatePicker"
import Modal from "@/components/shared/Modal"
import PatientAvatar from "@/components/shared/PatientAvatar"
import PatientEmailField from "@/components/shared/PatientEmailField"
import PhoneInput from "@/components/shared/PhoneInput"
import RequiredMark from "@/components/shared/RequiredMark"
import { useToast } from "@/components/shared/Toast"
import { checkDuplicatePatient, createPatient, updatePatient } from "@/lib/actions/patients"
import { BLOOD_TYPES, GENDER_OPTIONS } from "@/lib/constants/patient"
import {
  EMPTY_PATIENT_FORM,
  FIELD_ORDER,
  SECTION_FIELDS,
  ageLabel,
  changedFields,
  changesLabel,
  fieldList,
  idDigits,
  sectionStatus,
  validatePatientForm,
  type PatientField,
  type PatientFormData,
  type PatientFormErrors,
  type PatientSection,
} from "@/lib/patient-form-rules"
import { patientAge } from "@/lib/patient-list-rules"
import { resolvePatientEmail } from "@/lib/patient-email"
import { joinPhone, splitPhone } from "@/lib/phone-countries"
import { venezuelaDate } from "@/lib/venezuela-time"
import type { Appointment } from "@/types/appointments"
import AppointmentModal from "../../agenda/components/AppointmentModal"
import { useUnsavedGuard } from "./useUnsavedGuard"

type Props =
  | { mode: "new"; doctorId: string; isGoogleConnected: boolean; appointments: Appointment[] }
  | { mode: "edit"; patientId: string; patientName: string; initial: PatientFormData }

type Duplicate = { id: string; name: string }

const SECTIONS: { n: PatientSection; title: string; help: string }[] = [
  { n: 1, title: "Datos personales", help: "Cómo se identifica el paciente." },
  { n: 2, title: "Contacto", help: "Por aquí le llegan las citas y los avisos." },
  { n: 3, title: "Contacto de emergencia", help: "A quién llamar si pasa algo durante la consulta." },
]

// El orden en que se muestran (se guardan los valores de GENDER_OPTIONS).
const GENDER_ORDER: (typeof GENDER_OPTIONS)[number][] = ["Femenino", "Masculino", "Otro", "Prefiero no decir"]

const fieldBase =
  "rounded-lg border bg-surface-container-lowest px-4 py-3 text-on-surface outline-none transition-all placeholder:text-outline/60 focus:border-primary focus:ring-2 focus:ring-primary/20"
const inputCls = `h-12 w-full text-base ${fieldBase}`
const labelCls = "mb-1.5 flex items-center gap-2 text-sm font-semibold text-on-surface-variant"
const primaryCls =
  "inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-gradient-to-br from-primary to-primary-container px-5 text-sm font-semibold text-on-primary shadow-md transition-all hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:brightness-100"
const secondaryCls =
  "inline-flex h-11 items-center justify-center rounded-lg border border-primary/30 px-5 text-sm font-semibold text-primary transition-colors hover:bg-primary-fixed/50"

/** Un teléfono viejo ("+58 (412) 000-0000") y el mismo recién escrito no son un cambio. */
function samePhoneShape(data: PatientFormData): PatientFormData {
  const normalize = (value: string) => {
    if (!value) return ""
    const { iso, local } = splitPhone(value)
    return joinPhone(iso, local) || value
  }
  return { ...data, phone: normalize(data.phone), emergencyPhone: normalize(data.emergencyPhone) }
}

const fieldId = (field: PatientField) => `pf-${field}`

export default function PatientForm(props: Props) {
  const router = useRouter()
  const toast = useToast()
  const editing = props.mode === "edit"
  const initial = props.mode === "edit" ? props.initial : EMPTY_PATIENT_FORM

  const [data, setData] = useState<PatientFormData>(initial)
  const [errors, setErrors] = useState<PatientFormErrors>({})
  const [duplicate, setDuplicate] = useState<Duplicate | null>(null)
  const [saved, setSaved] = useState<{ id: string } | null>(null)
  const [done, setDone] = useState(false)
  const [scheduling, setScheduling] = useState(false)
  // Los teléfonos guardan su propio estado: al deshacer o limpiar se vuelven a montar.
  const [resetKey, setResetKey] = useState(0)
  const [isSaving, startSaving] = useTransition()
  const idNumberRef = useRef(data.idNumber)

  const changed = changedFields(samePhoneShape(initial), samePhoneShape(data))
  const dirty = changed.length > 0 && !saved && !done
  const guard = useUnsavedGuard(dirty)
  const today = venezuelaDate()
  const age = ageLabel(patientAge(data.dateOfBirth || null, null, today))

  // Al guardar uno nuevo, el foco pasa a la primera opción de "¿Qué sigue?".
  useEffect(() => {
    if (saved) document.querySelector<HTMLElement>("[data-next-step]")?.focus({ preventScroll: true })
  }, [saved])

  function set<K extends keyof PatientFormData>(field: K, value: PatientFormData[K]) {
    setData((prev) => ({ ...prev, [field]: value }))
    const key = field === "noEmail" ? "email" : (field as PatientField)
    setErrors((prev) => (prev[key] ? { ...prev, [key]: undefined } : prev))
    if (field === "idNumber") {
      idNumberRef.current = value as string
      setDuplicate(null)
    }
  }

  function checkIdNumber() {
    const idNumber = data.idNumber.trim()
    if (!idNumber) return
    // La cédula que ya tenía la ficha no se vuelve a comprobar (igual que en el servidor).
    if (editing && idDigits(idNumber) === idDigits(initial.idNumber)) return
    checkDuplicatePatient(idNumber, props.mode === "edit" ? props.patientId : undefined)
      .then((match) => {
        // Si la cédula cambió mientras tanto, la respuesta ya no sirve.
        if (idNumberRef.current.trim() === idNumber) setDuplicate(match)
      })
      .catch(() => {})
  }

  function focusFirst(found: PatientFormErrors, repeated: boolean) {
    const field = FIELD_ORDER.find((f) => found[f] || (f === "idNumber" && repeated))
    if (field) document.getElementById(fieldId(field))?.focus()
  }

  function submit(e: FormEvent) {
    e.preventDefault()
    if (isSaving || (editing && changed.length === 0)) return

    const found = validatePatientForm(data, {
      phoneDigits: splitPhone(data.phone).local.replace(/\D/g, "").length,
      emailOk: !("error" in resolvePatientEmail(data.email, data.noEmail)),
      today,
    })
    setErrors(found)
    if (Object.keys(found).length > 0 || duplicate) {
      focusFirst(found, Boolean(duplicate))
      toast.error("Revisa los campos marcados en rojo.")
      return
    }

    startSaving(async () => {
      const result =
        props.mode === "edit" ? await updatePatient(props.patientId, data) : await createPatient(data)
      if (result.error || !result.patientId) {
        if (result.errors) setErrors(result.errors)
        if (result.duplicate) setDuplicate(result.duplicate)
        focusFirst(result.errors ?? {}, Boolean(result.duplicate))
        toast.error(result.error ?? "No pudimos guardar. Intenta de nuevo.")
        return
      }
      if (props.mode === "edit") {
        setDone(true)
        toast.success(`Guardaste los cambios de ${data.fullName.trim()}.`)
        router.push(`/patients/${props.patientId}`)
      } else {
        setSaved({ id: result.patientId })
        window.scrollTo({ top: 0 })
      }
    })
  }

  function reset() {
    setData(initial)
    idNumberRef.current = initial.idNumber
    setErrors({})
    setDuplicate(null)
    setResetKey((k) => k + 1)
  }

  function goToSection(n: PatientSection) {
    const section = document.getElementById(`pf-section-${n}`)
    section?.scrollIntoView({ behavior: "smooth", block: "start" })
    section?.querySelector<HTMLElement>("input:not(:disabled)")?.focus({ preventScroll: true })
  }

  const backHref = props.mode === "edit" ? `/patients/${props.patientId}` : "/patients"
  const backTo = props.mode === "edit" ? props.patientName : "Pacientes"
  const title = editing ? "Editar datos del paciente" : saved ? "Paciente guardado" : "Nuevo paciente"
  const subtitle = editing
    ? "Los cambios se ven en la ficha apenas guardas."
    : saved
      ? "Ya está en tu lista de pacientes."
      : "Primero sus datos. La historia clínica la creas después, cuando venga a consulta."

  /** Etiqueta con su asterisco y, al editar, la marca "Cambiado". */
  const label = (field: PatientField, text: string, required = false): ReactNode => (
    <>
      <span>
        {text}
        {required && <> <RequiredMark /></>}
      </span>
      {editing && changed.includes(field) && (
        <span className="rounded-full bg-primary-fixed px-2 py-0.5 text-xs font-semibold text-primary">Cambiado</span>
      )}
    </>
  )
  const border = (field: PatientField) =>
    errors[field] || (field === "idNumber" && duplicate)
      ? "border-error"
      : editing && changed.includes(field)
        ? "border-primary/50"
        : "border-outline-variant/40"
  const error = (field: PatientField) =>
    errors[field] ? (
      <p id={`${fieldId(field)}-error`} className="mt-1 text-sm text-error">
        {errors[field]}
      </p>
    ) : null
  const a11y = (field: PatientField) => ({
    "aria-invalid": Boolean(errors[field]),
    "aria-describedby": errors[field] ? `${fieldId(field)}-error` : undefined,
  })

  const textField = (field: PatientField, text: string, placeholder: string, required = false) => (
    <div>
      <label htmlFor={fieldId(field)} className={labelCls}>
        {label(field, text, required)}
      </label>
      <input
        id={fieldId(field)}
        type="text"
        autoComplete="off"
        value={data[field]}
        required={required}
        placeholder={placeholder}
        onChange={(e) => set(field, e.target.value)}
        className={`${inputCls} ${border(field)}`}
        {...a11y(field)}
      />
      {error(field)}
    </div>
  )

  const chips = (
    field: "gender" | "bloodType",
    text: string,
    options: { value: string; label: string }[],
    { required = false, clearable = false } = {},
  ) => (
    <div className="md:col-span-2">
      <span id={`${fieldId(field)}-label`} className={labelCls}>
        {label(field, text, required)}
      </span>
      <div role="radiogroup" aria-labelledby={`${fieldId(field)}-label`} className="flex flex-wrap gap-2">
        {options.map((option) => {
          const on = data[field] === option.value
          return (
            <button
              key={option.label}
              type="button"
              role="radio"
              aria-checked={on}
              onClick={() => set(field, on && clearable ? "" : option.value)}
              className={`h-11 min-w-14 rounded-full border px-4 text-sm font-semibold transition-colors ${
                on
                  ? "border-sidebar bg-sidebar text-on-primary"
                  : "border-outline-variant/40 bg-surface-container-lowest text-secondary hover:border-primary/30 hover:text-on-surface"
              }`}
            >
              {option.label}
            </button>
          )
        })}
      </div>
    </div>
  )

  const genderOptions = [
    ...GENDER_ORDER.map((g) => ({ value: g, label: g === "Prefiero no decir" ? "Prefiere no decir" : g })),
    // Un valor viejo que no está en la lista se muestra igual, para no borrarlo al guardar.
    ...(initial.gender && !(GENDER_OPTIONS as readonly string[]).includes(initial.gender)
      ? [{ value: initial.gender, label: initial.gender }]
      : []),
  ]
  const bloodOptions = [...BLOOD_TYPES.map((t) => ({ value: t as string, label: t.replace("-", "−") })), { value: "", label: "Desconocido" }]

  const sectionCard = (n: PatientSection, children: ReactNode) => (
    <section
      id={`pf-section-${n}`}
      aria-labelledby={`pf-title-${n}`}
      className="scroll-mt-4 rounded-3xl bg-surface-container-lowest p-4 shadow-sm sm:p-6"
    >
      <div className="mb-5 flex items-start gap-3">
        <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-primary-fixed text-sm font-bold text-primary">
          {n}
        </span>
        <div>
          <h2 id={`pf-title-${n}`} className="font-headline text-lg font-bold text-on-surface">
            {SECTIONS[n - 1].title}
          </h2>
          <p className="text-sm text-secondary">{SECTIONS[n - 1].help}</p>
        </div>
      </div>
      {children}
    </section>
  )

  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
      <BackButton href={backHref} to={backTo} />
      <header className="mb-6 mt-4">
        <h1 className="font-headline text-2xl font-extrabold text-on-surface sm:text-3xl">{title}</h1>
        <p className="mt-1 text-sm text-secondary">{subtitle}</p>
      </header>

      {saved && props.mode === "new" ? (
        <section aria-labelledby="pf-saved" className="max-w-3xl rounded-3xl bg-surface-container-lowest p-6 shadow-sm sm:p-8">
          <span aria-hidden="true" className="grid h-13 w-13 place-items-center rounded-2xl bg-success-container text-success">
            <span className="material-symbols-outlined">check</span>
          </span>
          <h2 id="pf-saved" className="mt-4 font-headline text-xl font-bold text-on-surface">
            Guardaste a {data.fullName.trim()}
          </h2>
          <p className="mt-2 text-sm text-secondary">
            Queda como <b className="text-on-surface">Primera consulta</b> hasta que crees su primera historia clínica. ¿Qué sigue?
          </p>
          <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-3">
            <NextStep href={`/patients/${saved.id}/history/new`} icon="note_add" title="Crear su historia clínica" help="Si ya está en consulta" primary />
            <NextStep onClick={() => setScheduling(true)} icon="calendar_month" title="Agendar su primera cita" help="Si viene otro día" />
            <NextStep href={`/patients/${saved.id}`} icon="person" title="Ver su ficha" help="Para revisar sus datos" />
          </div>
          <button
            type="button"
            onClick={() => {
              setSaved(null)
              reset()
              window.scrollTo({ top: 0 })
              setTimeout(() => document.getElementById(fieldId("fullName"))?.focus())
            }}
            className="mt-4 h-11 rounded-lg text-sm font-semibold text-primary hover:underline"
          >
            Registrar otro paciente
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-1 items-start gap-4 min-[1200px]:grid-cols-[16rem_minmax(0,1fr)]">
          <nav
            aria-label="Secciones del formulario"
            className="sticky top-4 hidden flex-col gap-3 rounded-3xl bg-surface-container-lowest p-4 shadow-sm min-[1200px]:flex"
          >
            {props.mode === "edit" && (
              <div className="flex items-center gap-3 border-b border-surface-container pb-3">
                <PatientAvatar fullName={props.patientName} size="md" />
                <div className="min-w-0">
                  <p className="text-sm font-bold text-on-surface">{props.patientName}</p>
                  <p className="text-sm text-secondary">
                    {[initial.idNumber || "Sin cédula", patientAge(initial.dateOfBirth || null, null, today)]
                      .filter((v) => v !== null)
                      .map((v) => (typeof v === "number" ? `${v} años` : v))
                      .join(" · ")}
                  </p>
                </div>
              </div>
            )}
            <ul className="flex flex-col gap-1">
              {SECTIONS.map((s) => {
                const status = sectionStatus(data, s.n)
                const n = changed.filter((f) => SECTION_FIELDS[s.n].includes(f)).length
                return (
                  <li key={s.n}>
                    <button
                      type="button"
                      onClick={() => goToSection(s.n)}
                      className="flex w-full items-center gap-3 rounded-2xl p-2 text-left transition-colors hover:bg-surface-container-low"
                    >
                      <span
                        aria-hidden="true"
                        className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg text-sm font-bold ${
                          status.complete ? "bg-success-container text-success" : "bg-primary-fixed text-primary"
                        }`}
                      >
                        {status.complete ? <span className="material-symbols-outlined text-lg">check</span> : s.n}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-on-surface">{s.title}</span>
                        <span className="block text-xs text-secondary">
                          {status.label}
                          {editing && n > 0 && <span className="font-semibold text-primary"> · {changesLabel(n)}</span>}
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
            <p className="border-t border-surface-container pt-3 text-xs text-secondary">
              Solo el nombre y el teléfono son obligatorios. Lo demás lo puedes completar cuando venga a consulta.
            </p>
          </nav>

          <form noValidate onSubmit={submit} className="flex w-full min-w-0 max-w-4xl flex-col gap-4">
            {sectionCard(
              1,
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="md:col-span-2">{textField("fullName", "Nombre completo", "Nombre y apellidos", true)}</div>
                <div>
                  <label htmlFor={fieldId("idNumber")} className={labelCls}>
                    {label("idNumber", "Cédula")}
                  </label>
                  <input
                    id={fieldId("idNumber")}
                    type="text"
                    autoComplete="off"
                    value={data.idNumber}
                    placeholder="V-12345678"
                    onChange={(e) => set("idNumber", e.target.value)}
                    onBlur={checkIdNumber}
                    aria-invalid={Boolean(duplicate)}
                    aria-describedby={duplicate ? "pf-duplicate" : undefined}
                    className={`${inputCls} ${border("idNumber")}`}
                  />
                  {duplicate && (
                    <p id="pf-duplicate" role="alert" className="mt-1 text-sm text-error">
                      Ya tienes a{" "}
                      <Link href={`/patients/${duplicate.id}`} className="font-semibold underline">
                        {duplicate.name}
                      </Link>{" "}
                      con esa cédula.
                    </p>
                  )}
                </div>
                <div>
                  <label id="pf-dateOfBirth-label" htmlFor={fieldId("dateOfBirth")} className={labelCls}>
                    {label("dateOfBirth", "Fecha de nacimiento")}
                  </label>
                  <DatePicker
                    id={fieldId("dateOfBirth")}
                    labelledBy="pf-dateOfBirth-label"
                    value={data.dateOfBirth}
                    onChange={(v) => set("dateOfBirth", v)}
                    max={today}
                    invalid={Boolean(errors.dateOfBirth)}
                    describedBy={errors.dateOfBirth ? `${fieldId("dateOfBirth")}-error` : undefined}
                    clearable
                  />
                  {age && <p className="mt-1 text-sm text-secondary">{age}</p>}
                  {error("dateOfBirth")}
                </div>
                {chips("gender", "Identidad de género", genderOptions, { clearable: true })}
                {chips("bloodType", "Tipo de sangre", bloodOptions, { required: true })}
                <div className="md:col-span-2">{textField("occupation", "Ocupación", "Ej. Docente, ingeniera, comerciante")}</div>
              </div>,
            )}

            {sectionCard(
              2,
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label htmlFor={fieldId("phone")} className={labelCls}>
                    {label("phone", "Teléfono", true)}
                  </label>
                  <PhoneInput
                    key={resetKey}
                    id={fieldId("phone")}
                    name="phone"
                    defaultValue={data.phone}
                    onChange={(v) => set("phone", v)}
                    invalid={Boolean(errors.phone)}
                    describedBy={errors.phone ? `${fieldId("phone")}-error` : undefined}
                    fieldClassName={`h-12 ${fieldBase} ${border("phone")}`}
                  />
                  {error("phone")}
                </div>
                <PatientEmailField
                  id={fieldId("email")}
                  email={data.email}
                  noEmail={data.noEmail}
                  onEmailChange={(v) => set("email", v)}
                  onNoEmailChange={(v) => set("noEmail", v)}
                  error={errors.email}
                  label={
                    <>
                      Correo electrónico
                      {editing && changed.includes("email") && (
                        <span className="ml-2 rounded-full bg-primary-fixed px-2 py-0.5 text-xs font-semibold text-primary">Cambiado</span>
                      )}
                    </>
                  }
                  labelClassName="text-sm font-semibold text-on-surface-variant"
                  size="lg"
                  placeholder="paciente@correo.com"
                  checkboxBelow
                />
                <div className="md:col-span-2">{textField("address", "Dirección", "Calle, edificio, ciudad")}</div>
              </div>,
            )}

            {sectionCard(
              3,
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.8fr)_minmax(0,1.3fr)]">
                {textField("emergencyName", "Nombre", "Nombre completo")}
                {textField("emergencyRelation", "Parentesco", "Ej. Madre, esposo")}
                <div>
                  <label htmlFor={fieldId("emergencyPhone")} className={labelCls}>
                    {label("emergencyPhone", "Teléfono")}
                  </label>
                  <PhoneInput
                    key={resetKey}
                    id={fieldId("emergencyPhone")}
                    name="emergencyPhone"
                    defaultValue={data.emergencyPhone}
                    onChange={(v) => set("emergencyPhone", v)}
                    required={false}
                    fieldClassName={`h-12 ${fieldBase} ${border("emergencyPhone")}`}
                  />
                </div>
              </div>,
            )}

            <div
              className={`sticky bottom-2 z-10 flex flex-col gap-3 rounded-2xl bg-surface-container-lowest p-4 shadow-xl shadow-secondary/15 md:flex-row md:items-center md:justify-between ${
                editing && dirty ? "ring-2 ring-primary/20" : ""
              }`}
            >
              <p aria-live="polite" className={`text-sm ${editing && dirty ? "font-semibold text-primary" : "text-secondary"}`}>
                {!editing ? (
                  "Solo el nombre y el teléfono son obligatorios."
                ) : changed.length === 0 ? (
                  "Sin cambios todavía."
                ) : (
                  <>
                    Cambiaste {changed.length === 1 ? "1 dato" : `${changed.length} datos`}: {fieldList(changed)}.{" "}
                    <button
                      type="button"
                      onClick={() => {
                        reset()
                        toast.success("Deshiciste los cambios.")
                      }}
                      className="h-11 font-semibold underline"
                    >
                      Deshacer
                    </button>
                  </>
                )}
              </p>
              <div className="flex shrink-0 gap-2">
                <Link href={backHref} className={`${secondaryCls} flex-1 md:flex-none`}>
                  Cancelar
                </Link>
                <button type="submit" disabled={isSaving || (editing && changed.length === 0)} className={`${primaryCls} flex-1 md:flex-none`}>
                  {isSaving ? "Guardando…" : editing ? "Guardar cambios" : "Guardar paciente"}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      <Modal
        open={guard.asking}
        onClose={guard.stay}
        size="sm"
        kicker={editing ? "Editar datos" : "Nuevo paciente"}
        title="¿Salir sin guardar?"
        footer={
          <>
            <button type="button" onClick={guard.stay} className={secondaryCls}>
              Seguir editando
            </button>
            <button
              type="button"
              onClick={guard.leave}
              className="inline-flex h-11 items-center justify-center rounded-lg bg-error px-5 text-sm font-semibold text-on-primary transition-all hover:brightness-110"
            >
              Salir sin guardar
            </button>
          </>
        }
      >
        <p className="text-sm text-secondary">
          {props.mode === "edit"
            ? `Tienes ${changesLabel(changed.length)} sin guardar en los datos de ${props.patientName}. Si sales, se pierden.`
            : "Los datos que escribiste de este paciente se pierden."}
        </p>
      </Modal>

      {scheduling && saved && props.mode === "new" && (
        <AppointmentModal
          doctorId={props.doctorId}
          initialTab="registered"
          defaultDate={null}
          isGoogleConnected={props.isGoogleConnected}
          appointments={props.appointments}
          initialPatient={{
            id: saved.id,
            full_name: data.fullName.trim(),
            id_number: data.idNumber.trim() || null,
            email: data.noEmail ? null : data.email.trim(),
          }}
          onClose={() => setScheduling(false)}
          onSaved={(message) => {
            toast.success(message)
            setScheduling(false)
          }}
        />
      )}
    </div>
  )
}

function NextStep({
  href,
  onClick,
  icon,
  title,
  help,
  primary = false,
}: {
  href?: string
  onClick?: () => void
  icon: string
  title: string
  help: string
  primary?: boolean
}) {
  const cls = `flex w-full items-center gap-3 rounded-2xl p-4 text-left transition-all hover:-translate-y-0.5 md:flex-col md:items-start ${
    primary
      ? "bg-primary text-on-primary hover:shadow-lg"
      : "border border-outline-variant/40 bg-surface-container-lowest text-on-surface hover:border-primary/30 hover:bg-surface-container-low"
  }`
  const content = (
    <>
      <span
        aria-hidden="true"
        className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${
          primary ? "bg-on-primary/15 text-on-primary" : "bg-primary-fixed text-primary"
        }`}
      >
        <span className="material-symbols-outlined">{icon}</span>
      </span>
      <span>
        <span className="block text-base font-bold">{title}</span>
        <span className={`block text-sm ${primary ? "text-on-primary/80" : "text-secondary"}`}>{help}</span>
      </span>
    </>
  )
  return href ? (
    <Link href={href} className={cls} data-next-step>
      {content}
    </Link>
  ) : (
    <button type="button" onClick={onClick} className={cls}>
      {content}
    </button>
  )
}
