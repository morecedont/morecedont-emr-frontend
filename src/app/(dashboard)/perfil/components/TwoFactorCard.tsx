"use client"

import { useState, useTransition } from "react"
import { regenerateBackupCodes, restartTwoFactorSetup } from "@/lib/actions/two-factor"
import BackupCodes from "@/components/shared/two-factor/BackupCodes"

type Action = "codes" | "restart" | null

const labelClass = "block text-xs font-bold text-secondary uppercase tracking-wider mb-2"
const outlineButton =
  "w-full h-11 px-4 flex items-center justify-center gap-2 border border-primary text-primary font-semibold text-sm rounded-lg hover:bg-primary/5 transition-colors disabled:opacity-50"

// La cuenta que ve /perfil siempre tiene el 2FA activo (es obligatorio): aquí se
// generan códigos de respaldo nuevos o se cambia de app o de teléfono.
export default function TwoFactorCard() {
  const [isPending, startTransition] = useTransition()
  const [action, setAction] = useState<Action>(null)
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [newCodes, setNewCodes] = useState<string[] | null>(null)

  function choose(next: Action) {
    setAction((current) => (current === next ? null : next))
    setPassword("")
    setError(null)
    setNewCodes(null)
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    if (!password) {
      setError("Ingresa tu contraseña.")
      return
    }
    startTransition(async () => {
      if (action === "codes") {
        const result = await regenerateBackupCodes(password)
        setPassword("")
        if (result.error || !result.backupCodes) {
          setError(result.error ?? "No se pudieron generar los códigos. Intenta de nuevo.")
          return
        }
        setNewCodes(result.backupCodes)
        setAction(null)
      } else if (action === "restart") {
        // En éxito redirige a /configurar-2fa.
        const result = await restartTwoFactorSetup(password)
        setPassword("")
        if (result?.error) setError(result.error)
      }
    })
  }

  return (
    <section className="bg-surface-container-lowest rounded-xl p-4 sm:p-6 shadow-sm border border-outline-variant/10">
      <div className="flex items-center justify-between gap-2 mb-1">
        <h2 className="text-sm font-bold font-headline uppercase tracking-tight text-on-surface">
          Verificación en dos pasos
        </h2>
        <span className="inline-flex items-center gap-1 h-5 rounded-full text-[10px] font-bold uppercase tracking-wider px-2 bg-green-100 text-green-700">
          <span aria-hidden="true" className="material-symbols-outlined text-[12px]! leading-none">verified_user</span>
          Activa
        </span>
      </div>
      <p className="text-sm text-secondary mb-4">
        Al iniciar sesión te pedimos el código de tu app de autenticación.
      </p>

      {newCodes && (
        <div className="space-y-3 mb-4">
          <div
            role="status"
            className="flex items-start gap-2 px-3 py-2.5 bg-primary-fixed rounded-lg text-on-primary-fixed text-sm"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[16px]! shrink-0 mt-0.5">check_circle</span>
            <span>Estos son tus códigos nuevos. Los anteriores ya no sirven. No los vas a poder volver a ver.</span>
          </div>
          <BackupCodes codes={newCodes} />
        </div>
      )}

      <div className="space-y-2">
        <button
          type="button"
          onClick={() => choose("codes")}
          aria-expanded={action === "codes"}
          disabled={isPending}
          className={outlineButton}
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[18px]!">key</span>
          Generar códigos de respaldo nuevos
        </button>
        <button
          type="button"
          onClick={() => choose("restart")}
          aria-expanded={action === "restart"}
          disabled={isPending}
          className={outlineButton}
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[18px]!">smartphone</span>
          Cambiar de app o de teléfono
        </button>
      </div>

      {action && (
        <form onSubmit={handleSubmit} className="space-y-4 mt-4 bg-surface-container-low rounded-lg p-4" noValidate>
          <p className="text-sm text-on-surface-variant">
            {action === "codes"
              ? "Los códigos que tienes ahora dejarán de servir."
              : "Vas a configurar la verificación otra vez con el teléfono nuevo. Hasta terminar no podrás usar Morecedont."}
          </p>
          <div>
            <label htmlFor="twoFactorPassword" className={labelClass}>
              Confirma tu contraseña
            </label>
            <input className="w-full text-base bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-3 py-2.5 text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all disabled:opacity-60"
              id="twoFactorPassword"
              type="password"
              autoComplete="current-password"
              required
              aria-required="true"
              aria-invalid={!!error}
              aria-describedby={error ? "twoFactor-error" : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={isPending}
            />
          </div>
          {error && (
            <div
              id="twoFactor-error"
              role="alert"
              className="flex items-start gap-2 px-3 py-2.5 bg-error-container rounded-lg text-on-error-container text-sm"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[16px]! shrink-0 mt-0.5">error</span>
              <span>{error}</span>
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-2">
            <button
              type="submit"
              disabled={isPending}
              className="h-11 px-4 flex items-center justify-center gap-2 bg-gradient-to-r from-primary to-primary-container text-white font-semibold text-sm rounded-lg shadow-sm hover:brightness-110 transition-all disabled:opacity-60"
            >
              {isPending ? (
                <span aria-hidden="true" className="material-symbols-outlined text-[18px]! animate-spin">progress_activity</span>
              ) : action === "codes" ? (
                "Generar códigos"
              ) : (
                "Empezar de nuevo"
              )}
            </button>
            <button
              type="button"
              onClick={() => choose(null)}
              disabled={isPending}
              className="h-11 px-4 flex items-center justify-center text-sm font-semibold text-secondary rounded-lg hover:bg-surface-container-high transition-colors"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
