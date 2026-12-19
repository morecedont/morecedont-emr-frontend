"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState, useTransition } from "react"
import { signOut } from "@/lib/actions/auth"
import { confirmTwoFactorSetup, startTwoFactorSetup, type TwoFactorSetup } from "@/lib/actions/two-factor"
import TotpQrCode from "@/components/shared/two-factor/TotpQrCode"
import BackupCodes from "@/components/shared/two-factor/BackupCodes"

type Step = "password" | "scan" | "codes" | "done"

const inputClass =
  "block w-full px-4 py-3 bg-surface-container-lowest border border-outline-variant/30 rounded-lg text-base text-on-surface placeholder:text-outline/40 outline-none transition-all duration-200 focus:border-primary focus:ring-4 focus:ring-primary/10 disabled:opacity-60"

const primaryButton =
  "w-full flex items-center justify-center gap-2 bg-gradient-to-r from-primary to-primary-container text-white font-semibold text-base h-11 py-3 rounded-lg shadow-md hover:brightness-110 hover:shadow-lg active:scale-[0.98] transition-all duration-200 disabled:opacity-70 disabled:cursor-not-allowed disabled:active:scale-100"

const STEP_NUMBER: Record<Step, number> = { password: 1, scan: 2, codes: 3, done: 3 }

function ErrorBox({ id, msg }: { id: string; msg: string | null }) {
  if (!msg) return null
  return (
    <div
      id={id}
      role="alert"
      className="flex items-start gap-2 px-3 py-2.5 bg-error-container rounded-lg text-on-error-container text-sm"
    >
      <span aria-hidden="true" className="material-symbols-outlined text-[16px]! shrink-0 mt-0.5">error</span>
      <span>{msg}</span>
    </div>
  )
}

function Spinner() {
  return (
    <span aria-hidden="true" className="material-symbols-outlined text-[20px]! animate-spin">
      progress_activity
    </span>
  )
}

// La clave en grupos de 4 para copiarla a mano sin perderse.
const groupKey = (secret: string) => secret.replace(/(.{4})/g, "$1 ").trim()

export default function TwoFactorSetupFlow({
  email,
  alreadyEnabled,
}: {
  email: string
  alreadyEnabled: boolean
}) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  // useState con el valor inicial: si la página se vuelve a renderizar al activar
  // el 2FA (la action cambia la cookie), el paso no salta y se ven los códigos.
  const [step, setStep] = useState<Step>(alreadyEnabled ? "done" : "password")
  const [setup, setSetup] = useState<TwoFactorSetup | null>(null)
  const [password, setPassword] = useState("")
  const [code, setCode] = useState("")
  const [saved, setSaved] = useState(false)
  const [keyCopied, setKeyCopied] = useState(false)
  const [error, setError] = useState<string | null>(null)

  function handleStart(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    if (!password) {
      setError("Ingresa tu contraseña.")
      return
    }
    startTransition(async () => {
      const result = await startTwoFactorSetup(password)
      setPassword("")
      if (result.alreadyEnabled) {
        setStep("done")
        return
      }
      if (result.error || !result.setup) {
        setError(result.error ?? "No se pudo empezar la configuración. Intenta de nuevo.")
        return
      }
      setSetup(result.setup)
      setStep("scan")
    })
  }

  function handleConfirm(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    if (!/^\d{6}$/.test(code)) {
      setError("El código tiene 6 dígitos.")
      return
    }
    startTransition(async () => {
      const result = await confirmTwoFactorSetup(code)
      if (result.error) {
        setError(result.error)
        setCode("")
        return
      }
      setStep("codes")
    })
  }

  async function copyKey() {
    if (!setup) return
    try {
      await navigator.clipboard.writeText(setup.secret)
      setKeyCopied(true)
      setTimeout(() => setKeyCopied(false), 2500)
    } catch {
      setKeyCopied(false)
    }
  }

  if (step === "done") {
    return (
      <div className="flex flex-col items-center text-center gap-3">
        <span aria-hidden="true" className="material-symbols-filled text-primary text-[40px]">verified_user</span>
        <h1 className="font-headline text-2xl font-bold text-on-surface tracking-tight">
          Tu cuenta ya está protegida
        </h1>
        <p className="text-sm text-on-surface-variant">
          La verificación en dos pasos está activa. Puedes gestionarla en Mi perfil.
        </p>
        <Link
          href="/dashboard"
          className="mt-2 inline-flex items-center h-11 text-sm text-primary font-bold hover:underline"
        >
          Ir al inicio
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="text-center space-y-2">
        <p className="text-xs font-bold text-secondary uppercase tracking-wider">
          Paso {STEP_NUMBER[step]} de 3
        </p>
        <h1 className="font-headline text-2xl font-bold text-on-surface tracking-tight">
          {step === "password" && "Protege tu cuenta"}
          {step === "scan" && "Agrega Morecedont a tu app"}
          {step === "codes" && "Guarda tus códigos de respaldo"}
        </h1>
      </div>

      {step === "password" && (
        <form onSubmit={handleStart} className="space-y-5" noValidate>
          <div className="space-y-3 text-sm text-on-surface-variant">
            <p>
              Para cuidar los datos de tus pacientes, Morecedont te pide un código de tu teléfono
              además de la contraseña cada vez que inicias sesión.
            </p>
            <div className="bg-surface-container-low rounded-lg p-4 space-y-2">
              <p className="font-semibold text-on-surface">Necesitas una app de autenticación</p>
              <p>
                Por ejemplo Google Authenticator, Microsoft Authenticator o la de tu gestor de
                contraseñas. Si no tienes una, instálala ahora desde la tienda de tu teléfono.
              </p>
            </div>
          </div>
          <div className="space-y-1.5">
            <label htmlFor="password" className="block font-label text-sm font-semibold text-on-surface-variant">
              Confirma tu contraseña
            </label>
            <input className={inputClass}
              id="password"
              type="password"
              autoComplete="current-password"
              required
              aria-required="true"
              aria-invalid={!!error}
              aria-describedby={error ? "setup-error" : undefined}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              disabled={isPending}
            />
            <p className="text-xs text-on-surface-variant">
              Cuenta: <span className="font-semibold text-on-surface break-all">{email}</span>
            </p>
          </div>
          <ErrorBox id="setup-error" msg={error} />
          <button type="submit" disabled={isPending} className={primaryButton}>
            {isPending ? <><Spinner /> Preparando…</> : "Empezar"}
          </button>
        </form>
      )}

      {step === "scan" && setup && (
        <form onSubmit={handleConfirm} className="space-y-5" noValidate>
          <p className="text-sm text-on-surface-variant text-center">
            En la app, toca <span className="font-semibold text-on-surface">Agregar</span> y escanea
            este código.
          </p>
          <div className="flex justify-center">
            <div className="bg-surface-container-lowest rounded-xl p-2 shadow-sm">
              <TotpQrCode uri={setup.totpURI} />
            </div>
          </div>
          <details className="bg-surface-container-low rounded-lg px-4 py-1 text-sm">
            <summary className="min-h-11 flex items-center cursor-pointer font-semibold text-primary">
              ¿No puedes escanearlo? Escribe la clave
            </summary>
            <div className="pb-3 space-y-2">
              <p className="text-on-surface-variant">
                En la app elige &quot;Ingresar clave&quot;, ponle de nombre Morecedont y escribe:
              </p>
              <p className="font-mono text-base text-on-surface break-all bg-surface-container-lowest rounded-md px-3 py-2 select-all">
                {groupKey(setup.secret)}
              </p>
              <button
                type="button"
                onClick={copyKey}
                className="h-11 inline-flex items-center gap-2 text-primary font-bold hover:underline"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-[18px]!">
                  {keyCopied ? "check" : "content_copy"}
                </span>
                {keyCopied ? "Clave copiada" : "Copiar clave"}
              </button>
            </div>
          </details>
          <div className="space-y-1.5">
            <label htmlFor="code" className="block font-label text-sm font-semibold text-on-surface-variant">
              Escribe el código que muestra la app
            </label>
            <input className={`${inputClass} text-center font-headline font-bold tracking-[0.5em]`}
              id="code"
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
              aria-required="true"
              aria-invalid={!!error}
              aria-describedby={error ? "setup-error" : undefined}
              placeholder="000000"
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              disabled={isPending}
            />
          </div>
          <ErrorBox id="setup-error" msg={error} />
          <button type="submit" disabled={isPending} className={primaryButton}>
            {isPending ? <><Spinner /> Verificando…</> : "Activar"}
          </button>
        </form>
      )}

      {step === "codes" && setup && (
        <div className="space-y-5">
          <p className="text-sm text-on-surface-variant">
            Si pierdes o cambias el teléfono, entra con uno de estos códigos. Cada uno sirve una
            sola vez. Guárdalos fuera del teléfono: impresos o en tu gestor de contraseñas.{" "}
            <span className="font-semibold text-on-surface">No los vas a poder volver a ver.</span>
          </p>
          <BackupCodes codes={setup.backupCodes} />
          <label className="flex items-center gap-3 min-h-11 cursor-pointer select-none">
            <input className="h-5 w-5 shrink-0 text-base accent-primary rounded"
              type="checkbox"
              checked={saved}
              onChange={(e) => setSaved(e.target.checked)}
            />
            <span className="text-sm text-on-surface">Guardé los códigos en un lugar seguro</span>
          </label>
          <button
            type="button"
            disabled={!saved}
            onClick={() => router.replace("/dashboard")}
            className={primaryButton}
          >
            Ir al inicio
          </button>
        </div>
      )}

      {step !== "codes" && (
        <form action={signOut} className="text-center">
          <button
            type="submit"
            className="inline-flex items-center h-11 text-sm font-semibold text-secondary hover:underline"
          >
            Cerrar sesión
          </button>
        </form>
      )}
    </div>
  )
}
