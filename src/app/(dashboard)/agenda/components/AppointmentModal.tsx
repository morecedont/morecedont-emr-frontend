"use client"

// Modal de cita: crear (paciente registrado o nuevo) y editar.
// Reemplaza a NewAppointmentSlideOver y NewPatientSlideOver.
// En celular es una hoja desde abajo; desde md, un modal centrado en dos columnas.
// Con el modal abierto la página de fondo no hace scroll.

import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useTransition } from "react"
import ClinicSelector, { type SelectedClinic } from "@/components/shared/ClinicSelector"
import DatePicker, { shortDateLabel, toDateValue } from "@/components/shared/DatePicker"
import TimePicker, { ampmLabel, fromMinutes } from "@/components/shared/TimePicker"
import PatientEmailField from "@/components/shared/PatientEmailField"
import PatientPicker, { type PickedPatient } from "./PatientPicker"
import {
  createAppointment,
  updateAppointment,
  cancelAppointment,
  deleteAppointment,
  scheduleNewPatient,
} from "@/lib/actions/appointments"
import { setPatientEmail } from "@/lib/actions/patients"
import { resolvePatientEmail } from "@/lib/patient-email"
import { findOverlaps } from "@/lib/appointment-rules"
import type { Appointment } from "@/types/appointments"

export type AppointmentModalTab = "registered" | "new"

const DURATIONS = [
  { value: 30, label: "30 min" },
  { value: 45, label: "45 min" },
  { value: 60, label: "1 h" },
  { value: 90, label: "1 h 30" },
  { value: 120, label: "2 h" },
]
const REASONS = ["Revisión", "Limpieza", "Extracción", "Implante", "Ortodoncia", "Endodoncia", "Otro"]

const labelCls = "block text-xs font-bold text-secondary uppercase tracking-wider mb-2"
const inputCls =
  "w-full text-base bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-3 py-2.5 text-on-surface placeholder:text-outline/60 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
const inputErrCls =
  "w-full text-base bg-surface-container-lowest border border-error/50 rounded-lg px-3 py-2.5 text-on-surface placeholder:text-outline/60 focus:outline-none focus:ring-2 focus:ring-error/20 focus:border-error transition-all"

function Req() {
  return <span className="text-error"> *</span>
}

function FieldError({ id, text }: { id: string; text?: string | null }) {
  if (!text) return null
  return (
    <p id={id} className="text-xs text-error mt-1">
      {text}
    </p>
  )
}

type Errors = Partial<Record<"patient" | "patientEmail" | "fullName" | "phone" | "email" | "age" | "clinic" | "date" | "time", string>>

interface Props {
  doctorId: string
  initialTab: AppointmentModalTab
  defaultDate: Date | null
  isGoogleConnected: boolean
  /** Si viene, el modal edita esa cita. */
  appointment?: Appointment | null
  /** Citas del mes que se ve: marcan días y horas ocupadas. */
  appointments: Appointment[]
  onClose: () => void
  /** Se guardó (o se canceló o borró). `notice` es el mensaje para mostrar en la agenda. */
  onSaved: (notice: string) => void
}

export default function AppointmentModal({
  doctorId,
  initialTab,
  defaultDate,
  isGoogleConnected,
  appointment,
  appointments,
  onClose,
  onSaved,
}: Props) {
  const uid = useId()
  const isEdit = !!appointment
  const today = toDateValue(new Date())
  const apptDate = appointment ? new Date(appointment.scheduled_at) : null
  const ACTIVE = new Set(["scheduled", "confirmed"])

  const [tab, setTab] = useState<AppointmentModalTab>(isEdit ? "registered" : initialTab)
  const [visible, setVisible] = useState(false)

  // Paciente registrado
  const [patient, setPatient] = useState<PickedPatient | null>(
    appointment
      ? { id: appointment.patient_id, full_name: appointment.patient.full_name, id_number: null, email: appointment.patient.email }
      : null
  )
  const [patientEmail, setPatientEmailInput] = useState("")
  const [patientNoEmail, setPatientNoEmail] = useState(false)

  // Paciente nuevo
  const [fullName, setFullName] = useState("")
  const [phone, setPhone] = useState("")
  const [age, setAge] = useState("")
  const [email, setEmail] = useState("")
  const [noEmail, setNoEmail] = useState(false)

  // Cita
  const [clinic, setClinic] = useState<SelectedClinic | null>(
    appointment ? { id: appointment.clinic_id, name: appointment.clinic.name } : null
  )
  const [date, setDate] = useState(() => {
    if (apptDate) return toDateValue(apptDate)
    const d = defaultDate ? toDateValue(defaultDate) : today
    return d < today ? today : d
  })
  const [time, setTime] = useState(() =>
    apptDate ? `${String(apptDate.getHours()).padStart(2, "0")}:${String(apptDate.getMinutes()).padStart(2, "0")}` : ""
  )
  const [duration, setDuration] = useState(appointment?.duration_minutes ?? 30)
  const [reason, setReason] = useState(appointment?.treatment_type ?? REASONS[0])
  const [notes, setNotes] = useState(appointment?.notes ?? "")
  const [gcalSync, setGcalSync] = useState(appointment?.gcal_sync_enabled ?? true)

  const [errors, setErrors] = useState<Errors>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [isSaving, startSave] = useTransition()
  const [isRemoving, startRemove] = useTransition()
  const busyAction = isSaving || isRemoving

  // ── Entrada, scroll del fondo bloqueado, Escape ────────────────────────────
  useEffect(() => {
    const t = setTimeout(() => setVisible(true), 10)
    const html = document.documentElement
    const gap = window.innerWidth - html.clientWidth
    const prev = { overflow: html.style.overflow, paddingRight: document.body.style.paddingRight }
    html.style.overflow = "hidden"
    if (gap > 0) document.body.style.paddingRight = `${gap}px`
    return () => {
      clearTimeout(t)
      html.style.overflow = prev.overflow
      document.body.style.paddingRight = prev.paddingRight
    }
  }, [])

  // ── Sin scroll si todo entra (los desplegables pueden salir del cuerpo) ────
  const bodyRef = useRef<HTMLDivElement>(null)
  const [fits, setFits] = useState(false)
  useLayoutEffect(() => {
    const body = bodyRef.current
    if (!body) return
    const check = () => {
      const wide = window.matchMedia("(min-width: 768px)").matches
      setFits(false)
      requestAnimationFrame(() => setFits(wide && body.scrollHeight <= body.clientHeight + 1))
    }
    check()
    const ro = new ResizeObserver(check)
    Array.from(body.children).forEach((c) => ro.observe(c))
    window.addEventListener("resize", check)
    return () => {
      ro.disconnect()
      window.removeEventListener("resize", check)
    }
  }, [tab])

  // ── Días y horas ocupadas ──────────────────────────────────────────────────
  const active = useMemo(
    () => appointments.filter((a) => ACTIVE.has(a.status) && a.id !== appointment?.id),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [appointments, appointment?.id]
  )
  const marked = useMemo(() => new Set(active.map((a) => toDateValue(new Date(a.scheduled_at)))), [active])
  const sameDay = useMemo(
    () =>
      active
        .filter((a) => toDateValue(new Date(a.scheduled_at)) === date)
        .map((a) => ({ ...a, start: new Date(a.scheduled_at) })),
    [active, date]
  )
  const startAt = (hhmm: string) => {
    const [y, m, d] = date.split("-").map(Number)
    const [h, mi] = hhmm.split(":").map(Number)
    return new Date(y, m - 1, d, h, mi)
  }
  const overlapsAt = (hhmm: string) =>
    findOverlaps(
      startAt(hhmm),
      duration,
      sameDay.map((a) => ({ ...a, scheduled_at: a.start }))
    )
  const overlap = time ? overlapsAt(time)[0] : undefined
  const nowHHmm = (() => {
    const n = new Date()
    return `${String(n.getHours()).padStart(2, "0")}:${String(n.getMinutes()).padStart(2, "0")}`
  })()
  const timeDisabledUntil = !isEdit && date === today ? nowHHmm : null
  const minDate = apptDate && toDateValue(apptDate) < today ? toDateValue(apptDate) : today

  // ── Aviso del pie (lo que pasa hoy con Google Calendar) ────────────────────
  const shownEmail =
    tab === "registered"
      ? patient?.email || (!patientNoEmail && resolvePatientEmailOk(patientEmail))
      : !noEmail && resolvePatientEmailOk(email)
  const footerNote = !isGoogleConnected
    ? "Conecta Google Calendar para copiar tus citas a tu calendario."
    : !gcalSync
      ? "Esta cita no se copiará a tu Google Calendar."
      : shownEmail
        ? `Google Calendar le enviará la invitación a ${shownEmail}.`
        : "La cita se copia a tu Google Calendar."

  function clearError(key: keyof Errors) {
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  function switchTab(next: AppointmentModalTab, prefillName?: string) {
    setTab(next)
    setErrors({})
    setFormError(null)
    if (prefillName) setFullName(prefillName)
  }

  // ── Guardar ────────────────────────────────────────────────────────────────
  function validate(): { ok: boolean; mail?: string | null } {
    const e: Errors = {}
    let mail: string | null | undefined
    if (tab === "registered") {
      if (!patient) e.patient = "Elige un paciente."
      else if (!patient.email) {
        const r = resolvePatientEmail(patientEmail, patientNoEmail)
        if ("error" in r) e.patientEmail = r.error
        else mail = r.email
      }
    } else {
      if (fullName.trim().length < 3) e.fullName = "Escribe el nombre del paciente."
      if (phone.replace(/\D/g, "").length < 7) e.phone = "Escribe un teléfono válido."
      const r = resolvePatientEmail(email, noEmail)
      if ("error" in r) e.email = r.error
      else mail = r.email
      if (age.trim()) {
        const n = Number(age)
        if (!Number.isInteger(n) || n < 0 || n > 130) e.age = "Escribe una edad entre 0 y 130."
      }
    }
    if (!clinic) e.clinic = "Elige una de tus clínicas."
    if (!date) e.date = "Elige la fecha."
    if (!time) e.time = "Elige la hora."
    setErrors(e)
    const first = Object.keys(e)[0]
    if (first) {
      const target = document.querySelector<HTMLElement>(`[data-field="${first}"] input:not([type=checkbox]), [data-field="${first}"] button`)
      target?.focus()
    }
    return { ok: !first, mail }
  }

  function handleSave() {
    setFormError(null)
    const { ok, mail } = validate()
    if (!ok || !clinic) return
    const scheduledAt = startAt(time).toISOString()
    const when = `${shortDateLabel(date)}, ${ampmLabel(time)}`

    startSave(async () => {
      let warning: string | undefined
      if (tab === "new") {
        const res = await scheduleNewPatient({
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: mail ?? null,
          noEmail,
          referredBy: null,
          approximateAge: age.trim() ? Number(age) : null,
          clinicId: clinic.id,
          scheduledAt,
          durationMinutes: duration,
          reasonForVisit: reason,
          gcalSyncEnabled: gcalSync,
        })
        if (res.error) return setFormError(res.error)
        warning = res.warning
      } else {
        if (!patient) return
        if (!patient.email && mail) {
          const saved = await setPatientEmail(patient.id, mail)
          if (saved.error) return setFormError(saved.error)
          setPatient({ ...patient, email: saved.email ?? mail })
        }
        const payload = {
          patientId: patient.id,
          clinicId: clinic.id,
          scheduledAt,
          durationMinutes: duration,
          treatmentType: reason,
          notes: notes.trim() || null,
          gcalSyncEnabled: gcalSync,
        }
        const res = isEdit && appointment ? await updateAppointment({ id: appointment.id, ...payload }) : await createAppointment(payload)
        if (res.error) return setFormError(res.error)
        warning = res.warning
      }
      onSaved(`${isEdit ? "Cita actualizada" : "Cita guardada"}: ${when}.${warning ? ` ${warning}` : ""}`)
      onClose()
    })
  }

  function handleCancelAppointment() {
    if (!appointment) return
    setFormError(null)
    startRemove(async () => {
      const res = await cancelAppointment(appointment.id)
      if (res.error) return setFormError(res.error)
      onSaved("Cita cancelada.")
      onClose()
    })
  }

  function handleDelete() {
    if (!appointment) return
    setFormError(null)
    startRemove(async () => {
      const res = await deleteAppointment(appointment.id)
      if (res.error) return setFormError(res.error)
      onSaved("Cita eliminada.")
      onClose()
    })
  }

  const title = isEdit ? "Editar cita" : tab === "new" ? "Agendar paciente nuevo" : "Nueva cita"
  const errId = (k: string) => `${uid}-${k}-error`

  return (
    <div
      className={`fixed inset-0 z-50 flex items-end md:items-center justify-center bg-on-surface/40 md:p-4 transition-opacity duration-200 ${visible ? "opacity-100" : "opacity-0"}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busyAction) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${uid}-title`}
        onKeyDown={(e) => {
          if (e.key === "Escape" && !busyAction) onClose()
        }}
        className={`relative flex w-full max-h-[90dvh] md:max-w-4xl flex-col rounded-t-xl md:rounded-xl bg-surface-container-lowest shadow-xl shadow-secondary/15 transition-transform duration-300 ${
          visible ? "translate-y-0" : "translate-y-6"
        } ${fits ? "md:overflow-visible" : ""}`}
      >
        {/* Cabecera */}
        <div className="flex flex-wrap items-center gap-3 px-5 pt-5 pb-3 md:px-6">
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-primary">Agenda</p>
            <h2 id={`${uid}-title`} className="font-headline text-lg font-semibold text-on-surface truncate">
              {title}
            </h2>
          </div>
          {!isEdit && (
            <div role="tablist" aria-label="Tipo de paciente" className="order-last flex w-full rounded-xl bg-surface-container-low p-1 md:order-none md:w-auto">
              {(["registered", "new"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={tab === t}
                  onClick={() => switchTab(t)}
                  className={`h-11 flex-1 whitespace-nowrap rounded-lg px-2 text-sm font-semibold transition-colors sm:px-4 md:flex-none ${
                    tab === t ? "bg-surface-container-lowest text-on-surface shadow-sm" : "text-secondary hover:text-on-surface"
                  }`}
                >
                  {t === "registered" ? "Paciente registrado" : "Paciente nuevo"}
                </button>
              ))}
            </div>
          )}
          <button
            type="button"
            onClick={onClose}
            disabled={busyAction}
            aria-label="Cerrar"
            className="h-11 w-11 flex items-center justify-center rounded-lg text-outline hover:text-primary hover:bg-surface-container-low transition-colors"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[22px]! leading-none">close</span>
          </button>
        </div>

        {/* Cuerpo */}
        <div
          ref={bodyRef}
          className={`grid flex-1 grid-cols-1 gap-x-8 gap-y-4 px-5 pb-5 pt-2 md:grid-cols-2 md:px-6 overscroll-contain ${
            fits ? "md:overflow-visible" : "overflow-y-auto"
          }`}
        >
          {/* Columna izquierda: paciente, clínica, notas */}
          <div className="contents md:flex md:min-w-0 md:flex-col md:gap-4">
            {tab === "registered" ? (
              <>
                <div data-field="patient">
                  <label id={`${uid}-patient-label`} htmlFor={`${uid}-patient`} className={labelCls}>
                    Paciente
                    <Req />
                  </label>
                  <PatientPicker
                    id={`${uid}-patient`}
                    value={patient}
                    onChange={(p) => {
                      setPatient(p)
                      setPatientEmailInput("")
                      setPatientNoEmail(false)
                      clearError("patient")
                      clearError("patientEmail")
                    }}
                    onNotFound={(q) => switchTab("new", q)}
                    invalid={!!errors.patient}
                    describedBy={errors.patient ? errId("patient") : undefined}
                    labelledBy={`${uid}-patient-label`}
                  />
                  <FieldError id={errId("patient")} text={errors.patient} />
                </div>
                {patient && !patient.email && (
                  <div data-field="patientEmail" className="space-y-2 rounded-lg bg-warning-surface p-3">
                    <p className="flex items-start gap-2 text-sm text-warning">
                      <span aria-hidden="true" className="material-symbols-outlined text-[18px]! leading-none shrink-0">
                        warning
                      </span>
                      Este paciente no tiene correo. Agrégalo para enviarle la cita.
                    </p>
                    <PatientEmailField
                      id={`${uid}-patient-email`}
                      label="Correo del paciente"
                      email={patientEmail}
                      noEmail={patientNoEmail}
                      onEmailChange={(v) => {
                        setPatientEmailInput(v)
                        clearError("patientEmail")
                      }}
                      onNoEmailChange={(v) => {
                        setPatientNoEmail(v)
                        clearError("patientEmail")
                      }}
                      error={errors.patientEmail}
                      labelClassName="text-xs font-bold text-secondary"
                    />
                  </div>
                )}
              </>
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div data-field="fullName" className="sm:col-span-2">
                  <label htmlFor={`${uid}-name`} className={labelCls}>
                    Nombre completo
                    <Req />
                  </label>
                  <input
                    id={`${uid}-name`}
                    type="text"
                    autoComplete="off"
                    value={fullName}
                    onChange={(e) => {
                      setFullName(e.target.value)
                      clearError("fullName")
                    }}
                    placeholder="Ej. María Pérez"
                    aria-invalid={!!errors.fullName}
                    aria-describedby={errors.fullName ? errId("fullName") : undefined}
                    className={errors.fullName ? inputErrCls : inputCls}
                  />
                  <FieldError id={errId("fullName")} text={errors.fullName} />
                </div>
                <div data-field="phone">
                  <label htmlFor={`${uid}-phone`} className={labelCls}>
                    Teléfono
                    <Req />
                  </label>
                  <input
                    id={`${uid}-phone`}
                    type="tel"
                    inputMode="tel"
                    value={phone}
                    onChange={(e) => {
                      setPhone(e.target.value)
                      clearError("phone")
                    }}
                    placeholder="+58 412 1234567"
                    aria-invalid={!!errors.phone}
                    aria-describedby={errors.phone ? errId("phone") : undefined}
                    className={errors.phone ? inputErrCls : inputCls}
                  />
                  <FieldError id={errId("phone")} text={errors.phone} />
                </div>
                <div data-field="age">
                  <label htmlFor={`${uid}-age`} className={labelCls}>
                    Edad aprox. <span className="font-normal normal-case tracking-normal text-outline">(opcional)</span>
                  </label>
                  <input
                    id={`${uid}-age`}
                    type="text"
                    inputMode="numeric"
                    value={age}
                    onChange={(e) => {
                      setAge(e.target.value)
                      clearError("age")
                    }}
                    placeholder="Ej. 35"
                    aria-invalid={!!errors.age}
                    aria-describedby={errors.age ? errId("age") : undefined}
                    className={errors.age ? inputErrCls : inputCls}
                  />
                  <FieldError id={errId("age")} text={errors.age} />
                </div>
                <div data-field="email" className="sm:col-span-2">
                  <PatientEmailField
                    id={`${uid}-email`}
                    label="Correo"
                    email={email}
                    noEmail={noEmail}
                    onEmailChange={(v) => {
                      setEmail(v)
                      clearError("email")
                    }}
                    onNoEmailChange={(v) => {
                      setNoEmail(v)
                      clearError("email")
                    }}
                    error={errors.email}
                    labelClassName="block text-xs font-bold text-secondary uppercase tracking-wider"
                    placeholder="Para enviarle la cita"
                  />
                </div>
              </div>
            )}

            <div data-field="clinic">
              <p id={`${uid}-clinic-label`} className={labelCls}>
                Clínica
                <Req />
              </p>
              <ClinicSelector
                value={clinic}
                doctorId={doctorId}
                ariaLabel="Clínica"
                onChange={(c) => {
                  setClinic(c)
                  clearError("clinic")
                }}
              />
              <FieldError id={errId("clinic")} text={errors.clinic} />
            </div>

            {tab === "registered" && (
              <div className="order-last flex flex-col md:order-none md:flex-1">
                <label htmlFor={`${uid}-notes`} className={labelCls}>
                  Notas <span className="font-normal normal-case tracking-normal text-outline">(opcional)</span>
                </label>
                <textarea
                  id={`${uid}-notes`}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Escribe aquí alguna observación"
                  className={`${inputCls} min-h-16 flex-1 resize-none overflow-y-auto`}
                />
              </div>
            )}
          </div>

          {/* Columna derecha: fecha, hora, duración, motivo, Google */}
          <div className="contents md:flex md:min-w-0 md:flex-col md:gap-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div data-field="date">
                <p id={`${uid}-date-label`} className={labelCls}>
                  Fecha
                  <Req />
                </p>
                <DatePicker
                  id={`${uid}-date`}
                  value={date}
                  min={minDate}
                  marked={marked}
                  onChange={(v) => {
                    setDate(v)
                    clearError("date")
                    if (!isEdit && v === today && time && time <= nowHHmm) setTime("")
                  }}
                  labelledBy={`${uid}-date-label`}
                  invalid={!!errors.date}
                />
                <FieldError id={errId("date")} text={errors.date} />
              </div>
              <div data-field="time">
                <p id={`${uid}-time-label`} className={labelCls}>
                  Hora
                  <Req />
                </p>
                <TimePicker
                  id={`${uid}-time`}
                  value={time}
                  onChange={(v) => {
                    setTime(v)
                    clearError("time")
                  }}
                  disabledUntil={timeDisabledUntil}
                  isBusy={(t) => overlapsAt(t).length > 0}
                  labelledBy={`${uid}-time-label`}
                  invalid={!!errors.time}
                  describedBy={errors.time ? errId("time") : undefined}
                />
                <FieldError id={errId("time")} text={errors.time} />
              </div>
            </div>

            {overlap && (
              <p role="status" className="flex items-start gap-2 rounded-lg bg-warning-surface p-3 text-sm text-warning">
                <span aria-hidden="true" className="material-symbols-outlined text-[18px]! leading-none shrink-0">
                  warning
                </span>
                Se cruza con la cita de {overlap.patient.full_name} ({ampmLabel(fromMinutes(overlap.start.getHours() * 60 + overlap.start.getMinutes()))} a{" "}
                {ampmLabel(fromMinutes(overlap.start.getHours() * 60 + overlap.start.getMinutes() + overlap.duration_minutes))}). Puedes guardarla igual.
              </p>
            )}

            <fieldset>
              <legend className={labelCls}>
                Duración
                <Req />
              </legend>
              <div className="flex flex-wrap gap-2">
                {DURATIONS.map((d) => (
                  <button
                    key={d.value}
                    type="button"
                    aria-pressed={duration === d.value}
                    onClick={() => setDuration(d.value)}
                    className={`h-11 rounded-full border px-4 text-sm font-semibold transition-colors ${
                      duration === d.value
                        ? "border-primary bg-primary text-on-primary"
                        : "border-outline-variant/40 bg-surface-container-lowest text-secondary hover:border-primary/40 hover:text-on-surface"
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
                {!DURATIONS.some((d) => d.value === duration) && (
                  <span className="flex h-11 items-center rounded-full bg-primary px-4 text-sm font-semibold text-on-primary">
                    {duration} min
                  </span>
                )}
              </div>
            </fieldset>

            <fieldset>
              <legend className={labelCls}>
                Motivo
                <Req />
              </legend>
              <div className="flex flex-wrap gap-2">
                {[...REASONS, ...(REASONS.includes(reason) ? [] : [reason])].map((r) => (
                  <button
                    key={r}
                    type="button"
                    aria-pressed={reason === r}
                    onClick={() => setReason(r)}
                    className={`h-11 rounded-full border px-4 text-sm font-semibold transition-colors ${
                      reason === r
                        ? "border-primary bg-primary text-on-primary"
                        : "border-outline-variant/40 bg-surface-container-lowest text-secondary hover:border-primary/40 hover:text-on-surface"
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </fieldset>

            <label className="flex min-h-11 cursor-pointer items-center gap-3">
              <input
                type="checkbox"
                role="switch"
                checked={gcalSync}
                onChange={(e) => setGcalSync(e.target.checked)}
                className="peer sr-only"
              />
              <span
                aria-hidden="true"
                className="relative h-6 w-11 shrink-0 rounded-full bg-outline-variant transition-colors peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-2 after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-surface-container-lowest after:shadow after:transition-transform peer-checked:after:translate-x-5"
              />
              <span className="min-w-0">
                <span className="block text-sm font-semibold text-on-surface">Copiar a mi Google Calendar</span>
                <span className="block text-xs text-secondary">
                  {isGoogleConnected ? "El evento queda en tu calendario." : "Se guarda la preferencia; conecta Google arriba."}
                </span>
              </span>
            </label>
          </div>
        </div>

        {/* Pie */}
        <div className="flex flex-col gap-3 rounded-b-none bg-surface-container-low px-5 py-3 md:flex-row md:items-center md:rounded-b-xl md:px-6">
          {formError ? (
            <p role="alert" className="flex-1 text-sm text-error">
              {formError}
            </p>
          ) : isEdit ? (
            <div className="flex flex-1 flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCancelAppointment}
                disabled={busyAction}
                className="h-11 px-4 flex items-center gap-2 text-sm font-semibold text-secondary rounded-lg hover:bg-surface-container transition-colors"
              >
                {isRemoving ? "Cancelando…" : "Cancelar cita"}
              </button>
              {confirmingDelete ? (
                <button
                  type="button"
                  onClick={handleDelete}
                  disabled={busyAction}
                  className="h-11 px-6 flex items-center justify-center gap-2 bg-error text-white font-semibold text-sm rounded-lg hover:brightness-110 active:scale-[0.98] transition-all"
                >
                  {isRemoving ? "Eliminando…" : "Sí, eliminar"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  disabled={busyAction}
                  className="h-11 px-4 flex items-center gap-2 text-sm font-semibold text-error rounded-lg hover:bg-error-container/40 transition-colors"
                >
                  Eliminar
                </button>
              )}
            </div>
          ) : (
            <p className="flex flex-1 items-center gap-2 text-sm text-secondary">
              <span aria-hidden="true" className="material-symbols-outlined text-[18px]! leading-none text-primary">
                {gcalSync && isGoogleConnected ? "event_available" : "event_busy"}
              </span>
              {footerNote}
            </p>
          )}
          <div className="flex gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={busyAction}
              className="h-11 flex-1 px-6 flex items-center justify-center gap-2 border border-primary text-primary font-semibold text-sm rounded-lg hover:bg-primary/5 transition-colors disabled:opacity-50 md:flex-none"
            >
              Cerrar
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={busyAction}
              className="h-11 flex-1 px-6 flex items-center justify-center gap-2 bg-gradient-to-br from-primary to-primary-container text-white font-semibold text-sm rounded-lg shadow-md hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed md:flex-none"
            >
              {isSaving ? "Guardando…" : isEdit ? "Guardar cambios" : "Guardar cita"}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function resolvePatientEmailOk(v: string): string | null {
  const r = resolvePatientEmail(v, false)
  return "email" in r ? r.email : null
}

