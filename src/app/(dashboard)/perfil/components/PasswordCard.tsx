"use client"

import { useRef, useState, useTransition } from "react"
import { changePassword } from "@/lib/actions/profile"

type Errors = { current?: string; next?: string; confirm?: string }

const labelClass = "block text-xs font-bold text-secondary uppercase tracking-wider mb-2"

export default function PasswordCard() {
  const [isPending, startTransition] = useTransition()
  const [errors, setErrors] = useState<Errors>({})
  const [serverError, setServerError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setServerError(null)
    setSaved(false)
    const form = new FormData(e.currentTarget)
    const current = (form.get("currentPassword") as string) ?? ""
    const next = (form.get("newPassword") as string) ?? ""
    const confirm = (form.get("confirmPassword") as string) ?? ""

    const errs: Errors = {}
    if (!current) errs.current = "Ingresa tu contraseña actual."
    if (!next) errs.next = "Ingresa la contraseña nueva."
    else if (next.length < 8) errs.next = "Mínimo 8 caracteres."
    else if (next.length > 72) errs.next = "Máximo 72 caracteres."
    if (!errs.next && next !== confirm) errs.confirm = "Las contraseñas no coinciden."
    setErrors(errs)
    if (Object.keys(errs).length > 0) return

    startTransition(async () => {
      const result = await changePassword(current, next)
      if (result.error) {
        setServerError(result.error)
        return
      }
      formRef.current?.reset()
      setSaved(true)
    })
  }

  return (
    <section className="bg-surface-container-lowest rounded-xl p-4 sm:p-6 shadow-sm border border-outline-variant/10">
      <h2 className="text-sm font-bold font-headline uppercase tracking-tight text-on-surface mb-1">
        Contraseña
      </h2>
      <p className="text-sm text-secondary mb-4">
        Al cambiarla se cierran tus otras sesiones abiertas.
      </p>

      <form ref={formRef} onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="currentPassword" className={labelClass}>
            Contraseña actual
          </label>
          <input className="w-full text-base bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-3 py-2.5 text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all disabled:opacity-60"
            id="currentPassword"
            name="currentPassword"
            type="password"
            autoComplete="current-password"
            required
            aria-required="true"
            aria-invalid={!!errors.current}
            aria-describedby={errors.current ? "currentPassword-error" : undefined}
            disabled={isPending}
          />
          {errors.current && (
            <p id="currentPassword-error" role="alert" className="text-xs text-error mt-1">
              {errors.current}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-1 gap-4">
          <div>
            <label htmlFor="newPassword" className={labelClass}>
              Contraseña nueva
            </label>
            <input className="w-full text-base bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-3 py-2.5 text-on-surface placeholder:text-outline/60 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all disabled:opacity-60"
              id="newPassword"
              name="newPassword"
              type="password"
              autoComplete="new-password"
              placeholder="Mínimo 8 caracteres"
              required
              aria-required="true"
              aria-invalid={!!errors.next}
              aria-describedby={errors.next ? "newPassword-error" : undefined}
              disabled={isPending}
            />
            {errors.next && (
              <p id="newPassword-error" role="alert" className="text-xs text-error mt-1">
                {errors.next}
              </p>
            )}
          </div>
          <div>
            <label htmlFor="confirmPassword" className={labelClass}>
              Repite la contraseña nueva
            </label>
            <input className="w-full text-base bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-3 py-2.5 text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all disabled:opacity-60"
              id="confirmPassword"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              required
              aria-required="true"
              aria-invalid={!!errors.confirm}
              aria-describedby={errors.confirm ? "confirmPassword-error" : undefined}
              disabled={isPending}
            />
            {errors.confirm && (
              <p id="confirmPassword-error" role="alert" className="text-xs text-error mt-1">
                {errors.confirm}
              </p>
            )}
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
            <span>Listo, tu contraseña cambió.</span>
          </div>
        )}

        <button
          type="submit"
          disabled={isPending}
          className="w-full h-11 px-6 flex items-center justify-center gap-2 border border-primary text-primary font-semibold text-sm rounded-lg hover:bg-primary/5 transition-colors disabled:opacity-50"
        >
          {isPending ? (
            <>
              <span className="material-symbols-outlined text-[18px] animate-spin">progress_activity</span>
              Cambiando…
            </>
          ) : (
            "Cambiar contraseña"
          )}
        </button>
      </form>
    </section>
  )
}
