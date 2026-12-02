"use client"

import { useState, useTransition } from "react"
import { updateProfile, type ProfileUpdate } from "@/lib/actions/profile"
import { SPECIALTIES, normalizePhone } from "@/lib/validation"

type Props = {
  fullName: string
  email: string
  emailVerified: boolean
  phone: string
  phoneVerified: boolean
  licenseNumber: string
  specialty: string
}

type FieldErrors = Partial<Record<keyof ProfileUpdate, string>>

const labelClass = "block text-xs font-bold text-secondary uppercase tracking-wider"
// Fila de la etiqueta con alto fijo: con o sin badge, los inputs de una misma
// fila de la grilla quedan alineados.
const labelRowClass = "flex items-center justify-between gap-2 min-h-6 mb-2"

function Badge({ ok, okLabel, pendingLabel }: { ok: boolean; okLabel: string; pendingLabel: string }) {
  return ok ? (
    <span className="inline-flex items-center gap-1 h-5 rounded-full text-[10px] font-bold uppercase tracking-wider px-2 bg-green-100 text-green-700">
      <span aria-hidden="true" className="material-symbols-outlined text-[12px]">verified</span>
      {okLabel}
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 h-5 rounded-full text-[10px] font-bold uppercase tracking-wider px-2 bg-amber-100 text-amber-700">
      <span aria-hidden="true" className="material-symbols-outlined text-[12px]">schedule</span>
      {pendingLabel}
    </span>
  )
}

function FieldError({ id, msg }: { id: string; msg?: string }) {
  if (!msg) return null
  return (
    <p id={id} role="alert" className="text-xs text-error mt-1">
      {msg}
    </p>
  )
}

export default function ProfileForm(props: Props) {
  const [isPending, startTransition] = useTransition()
  const [errors, setErrors] = useState<FieldErrors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)

  // Si la especialidad guardada no está en la lista (dato viejo), se muestra igual.
  const specialties: string[] = [...SPECIALTIES]
  if (props.specialty && !specialties.includes(props.specialty)) specialties.unshift(props.specialty)

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setServerError(null)
    setSaved(null)
    const form = new FormData(e.currentTarget)
    const data: ProfileUpdate = {
      fullName: (form.get("fullName") as string) ?? "",
      phone: (form.get("phone") as string) ?? "",
      licenseNumber: (form.get("licenseNumber") as string) ?? "",
      specialty: (form.get("specialty") as string) ?? "",
    }

    const errs: FieldErrors = {}
    if (!data.fullName.trim()) errs.fullName = "El nombre completo es requerido."
    if (!data.phone.trim()) errs.phone = "El teléfono es requerido."
    else if (!normalizePhone(data.phone)) errs.phone = "Incluye el código de país, por ejemplo +58 412 123 4567."
    if (data.licenseNumber.trim().length < 4) errs.licenseNumber = "Mínimo 4 caracteres."
    if (!data.specialty) errs.specialty = "Selecciona una especialidad."
    setErrors(errs)
    if (Object.keys(errs).length > 0) return

    startTransition(async () => {
      const result = await updateProfile(data)
      if (result.error) {
        setServerError(result.error)
        return
      }
      setSaved(
        result.phoneChanged
          ? "Guardamos tus datos. Verifica tu teléfono nuevo para confirmarlo."
          : "Guardamos tus datos."
      )
    })
  }

  return (
    <section className="bg-surface-container-lowest rounded-xl p-4 sm:p-6 shadow-sm border border-outline-variant/10">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-sm font-bold font-headline uppercase tracking-tight text-on-surface">
          Datos personales
        </h2>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6" noValidate>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="md:col-span-2">
            <div className={labelRowClass}>
              <label htmlFor="fullName" className={labelClass}>
                Nombre completo
              </label>
            </div>
            <input className="w-full text-base bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-3 py-2.5 text-on-surface placeholder:text-outline/60 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all disabled:opacity-60"
              id="fullName"
              name="fullName"
              type="text"
              autoComplete="name"
              defaultValue={props.fullName}
              maxLength={120}
              required
              aria-required="true"
              aria-invalid={!!errors.fullName}
              aria-describedby={errors.fullName ? "fullName-error" : undefined}
              disabled={isPending}
            />
            <FieldError id="fullName-error" msg={errors.fullName} />
          </div>

          <div className="md:col-span-2 min-w-0">
            <div className={labelRowClass}>
              <span className={labelClass}>
                Correo electrónico
              </span>
              <Badge ok={props.emailVerified} okLabel="Verificado" pendingLabel="Sin verificar" />
            </div>
            <p className="w-full text-base bg-surface-container-low border border-outline-variant/20 rounded-lg px-3 py-2.5 text-on-surface-variant break-all">
              {props.email}
            </p>
            <p className="text-xs text-secondary mt-1">
              El correo no se puede cambiar desde aquí.
            </p>
          </div>

          <div className="min-w-0">
            <div className={labelRowClass}>
              <label htmlFor="phone" className={labelClass}>
                Teléfono
              </label>
              <Badge ok={props.phoneVerified} okLabel="Verificado" pendingLabel="Sin verificar" />
            </div>
            <input className="w-full text-base bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-3 py-2.5 text-on-surface placeholder:text-outline/60 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all disabled:opacity-60"
              id="phone"
              name="phone"
              type="tel"
              autoComplete="tel"
              placeholder="+58 412 123 4567"
              defaultValue={props.phone}
              required
              aria-required="true"
              aria-invalid={!!errors.phone}
              aria-describedby={errors.phone ? "phone-error" : "phone-help"}
              disabled={isPending}
            />
            {errors.phone ? (
              <FieldError id="phone-error" msg={errors.phone} />
            ) : (
              <p id="phone-help" className="text-xs text-secondary mt-1">
                Si lo cambias, tendrás que verificarlo de nuevo.
              </p>
            )}
          </div>

          <div>
            <div className={labelRowClass}>
              <label htmlFor="licenseNumber" className={labelClass}>
                Número de colegiatura / licencia
              </label>
            </div>
            <input className="w-full text-base bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-3 py-2.5 text-on-surface placeholder:text-outline/60 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all disabled:opacity-60"
              id="licenseNumber"
              name="licenseNumber"
              type="text"
              defaultValue={props.licenseNumber}
              maxLength={40}
              required
              aria-required="true"
              aria-invalid={!!errors.licenseNumber}
              aria-describedby={errors.licenseNumber ? "licenseNumber-error" : undefined}
              disabled={isPending}
            />
            <FieldError id="licenseNumber-error" msg={errors.licenseNumber} />
          </div>

          <div className="md:col-span-2">
            <div className={labelRowClass}>
              <label htmlFor="specialty" className={labelClass}>
                Especialidad
              </label>
            </div>
            <div className="relative">
              <select
                id="specialty"
                name="specialty"
                defaultValue={props.specialty}
                required
                aria-required="true"
                aria-invalid={!!errors.specialty}
                aria-describedby={errors.specialty ? "specialty-error" : undefined}
                disabled={isPending}
                className="w-full text-base bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-3 py-2.5 pr-10 text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all appearance-none disabled:opacity-60"
              >
                <option value="" disabled>
                  Seleccionar especialidad
                </option>
                {specialties.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
              <span
                aria-hidden="true"
                className="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 text-[20px] text-secondary pointer-events-none"
              >
                expand_more
              </span>
            </div>
            <FieldError id="specialty-error" msg={errors.specialty} />
          </div>
        </div>

        {serverError && (
          <div
            role="alert"
            className="flex items-center gap-2 px-3 py-2.5 bg-error-container rounded-lg text-on-error-container text-sm"
          >
            <span className="material-symbols-outlined text-[16px] shrink-0">error</span>
            <span>{serverError}</span>
          </div>
        )}
        {saved && (
          <div
            role="status"
            className="flex items-center gap-2 px-3 py-2.5 bg-primary-fixed rounded-lg text-on-primary-fixed text-sm"
          >
            <span className="material-symbols-outlined text-[16px] shrink-0">check_circle</span>
            <span>{saved}</span>
          </div>
        )}

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
          <button
            type="submit"
            disabled={isPending}
            className="w-full sm:w-auto h-11 px-6 flex items-center justify-center gap-2 bg-gradient-to-br from-primary to-primary-container text-white font-semibold text-sm rounded-lg shadow-md hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {isPending ? (
              <>
                <span className="material-symbols-outlined text-[18px] animate-spin">progress_activity</span>
                Guardando…
              </>
            ) : (
              "Guardar cambios"
            )}
          </button>
        </div>
      </form>
    </section>
  )
}
