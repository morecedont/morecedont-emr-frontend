"use client"

import { useState, useTransition } from "react"
import { resetTwoFactor } from "@/lib/actions/admin"

type Props = {
  id: string
  fullName: string
  email: string
  twoFactorEnabled: boolean
}

// Una cuenta activa en la búsqueda de "Verificación en dos pasos". Reiniciar pide
// la contraseña del admin.
export default function TwoFactorResetRow({ id, fullName, email, twoFactorEnabled }: Props) {
  const [isPending, startTransition] = useTransition()
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    if (!password) {
      setError("Ingresa tu contraseña.")
      return
    }
    startTransition(async () => {
      const result = await resetTwoFactor(id, password)
      setPassword("")
      if (result.error) {
        setError(result.error)
        return
      }
      setOpen(false)
      setDone(true)
    })
  }

  const passwordId = `reset-password-${id}`
  const errorId = `reset-error-${id}`

  return (
    <li className="bg-surface-container-lowest rounded-xl p-4 shadow-sm border border-outline-variant/10">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:justify-between">
        <div className="min-w-0">
          <p className="font-semibold text-on-surface truncate">{fullName}</p>
          <p className="text-sm text-on-surface-variant truncate">{email}</p>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 shrink-0">
          {done ? (
            <span role="status" className="inline-flex items-center gap-1 text-sm font-semibold text-primary">
              <span aria-hidden="true" className="material-symbols-outlined text-[18px]!">check_circle</span>
              Reiniciado. Le avisamos por correo.
            </span>
          ) : twoFactorEnabled ? (
            <>
              <span className="inline-flex items-center gap-1 h-5 self-start sm:self-auto rounded-full text-[10px] font-bold uppercase tracking-wider px-2 bg-success-container text-success">
                2FA activo
              </span>
              <button
                type="button"
                onClick={() => {
                  setOpen((o) => !o)
                  setError(null)
                }}
                aria-expanded={open}
                disabled={isPending}
                className="h-11 px-4 flex items-center justify-center gap-2 border border-error/50 text-error font-semibold text-sm rounded-lg hover:bg-error-container/30 transition-colors disabled:opacity-50"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[18px]!">restart_alt</span>
                Reiniciar 2FA
              </button>
            </>
          ) : (
            <span className="inline-flex items-center gap-1 h-5 self-start sm:self-auto rounded-full text-[10px] font-bold uppercase tracking-wider px-2 bg-warning-container text-warning">
              Sin configurar
            </span>
          )}
        </div>
      </div>

      {open && !done && (
        <form onSubmit={handleSubmit} className="mt-4 space-y-3 bg-surface-container-low rounded-lg p-4" noValidate>
          <p className="text-sm text-on-surface-variant">
            Se borra su configuración y se cierran sus sesiones. En su próximo login entra con la
            contraseña y configura el 2FA otra vez. Hazlo solo si confirmaste que es la persona
            (por ejemplo, por teléfono).
          </p>
          <div>
            <label htmlFor={passwordId} className="block text-xs font-bold text-secondary uppercase tracking-wider mb-2">
              Tu contraseña de admin
            </label>
            <input className="w-full text-base bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-3 py-2.5 text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all disabled:opacity-60"
              id={passwordId}
              type="password"
              autoComplete="current-password"
              required
              aria-required="true"
              aria-invalid={!!error}
              aria-describedby={error ? errorId : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={isPending}
            />
          </div>
          {error && (
            <div
              id={errorId}
              role="alert"
              className="flex items-start gap-2 px-3 py-2.5 bg-error-container rounded-lg text-on-error-container text-sm"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[16px]! shrink-0 mt-0.5">error</span>
              <span>{error}</span>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="submit"
              disabled={isPending}
              className="h-11 px-4 flex items-center justify-center gap-2 bg-error text-white font-semibold text-sm rounded-lg hover:brightness-110 transition-all disabled:opacity-60"
            >
              {isPending ? (
                <span aria-hidden="true" className="material-symbols-outlined text-[18px]! animate-spin">progress_activity</span>
              ) : (
                "Reiniciar 2FA de esta cuenta"
              )}
            </button>
            <button
              type="button"
              onClick={() => setOpen(false)}
              disabled={isPending}
              className="h-11 px-4 flex items-center justify-center text-sm font-semibold text-secondary rounded-lg hover:bg-surface-container-high transition-colors"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
    </li>
  )
}
