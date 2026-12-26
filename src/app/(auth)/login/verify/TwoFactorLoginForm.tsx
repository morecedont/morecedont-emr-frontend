"use client"

import Link from "next/link"
import { useState, useTransition } from "react"
import { verifyTwoFactorLogin } from "@/lib/actions/auth"

const codeInputClass =
  "block w-full px-4 py-3 bg-surface-container-lowest border border-outline-variant/30 rounded-lg text-base text-center text-on-surface placeholder:text-outline/40 outline-none transition-all duration-200 focus:border-primary focus:ring-4 focus:ring-primary/10 disabled:opacity-60"

// `next`: la página a la que vuelve después de entrar. La valida la action.
export default function TwoFactorLoginForm({ next }: { next?: string }) {
  const [isPending, startTransition] = useTransition()
  const [method, setMethod] = useState<"totp" | "backup">("totp")
  const [code, setCode] = useState("")
  const [trustDevice, setTrustDevice] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [expired, setExpired] = useState(false)

  function switchMethod() {
    setMethod((m) => (m === "totp" ? "backup" : "totp"))
    setCode("")
    setError(null)
  }

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    if (method === "totp" && !/^\d{6}$/.test(code)) {
      setError("El código tiene 6 dígitos.")
      return
    }
    if (method === "backup" && code.replace(/-/g, "").length !== 10) {
      setError("Escribe el código de respaldo completo, por ejemplo abcde-12345.")
      return
    }
    startTransition(async () => {
      const result = await verifyTwoFactorLogin({ code, method, trustDevice, next })
      // En éxito la action inicia sesión y redirige.
      if (result?.error) {
        setError(result.error)
        setExpired(!!result.expired)
        setCode("")
      }
    })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      <div className="space-y-1.5">
        <label htmlFor="code" className="block font-label text-sm font-semibold text-on-surface-variant">
          {method === "totp" ? "Código de la app" : "Código de respaldo"}
        </label>
        {method === "totp" ? (
          <input className={`${codeInputClass} font-headline font-bold tracking-[0.5em]`}
            key="totp"
            id="code"
            name="code"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            required
            aria-required="true"
            aria-invalid={!!error}
            aria-describedby={error ? "code-error" : undefined}
            placeholder="000000"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            disabled={isPending || expired}
            autoFocus
          />
        ) : (
          <input className={`${codeInputClass} font-mono tracking-wider`}
            key="backup"
            id="code"
            name="code"
            type="text"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            maxLength={11}
            required
            aria-required="true"
            aria-invalid={!!error}
            aria-describedby={error ? "code-error" : "backup-help"}
            placeholder="abcde-12345"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/[^A-Za-z0-9-]/g, "").slice(0, 11))}
            disabled={isPending || expired}
            autoFocus
          />
        )}
        {method === "backup" && (
          <p id="backup-help" className="text-xs text-on-surface-variant">
            Cada código de respaldo sirve una sola vez.
          </p>
        )}
      </div>

      <label className="flex items-center gap-3 min-h-11 cursor-pointer select-none">
        <input className="h-5 w-5 shrink-0 text-base accent-primary rounded"
          type="checkbox"
          checked={trustDevice}
          onChange={(e) => setTrustDevice(e.target.checked)}
          disabled={isPending || expired}
        />
        <span className="text-sm text-on-surface">
          Confiar en este dispositivo por 30 días
          <span className="block text-xs text-on-surface-variant">
            No lo marques en una computadora compartida.
          </span>
        </span>
      </label>

      {error && (
        <div
          id="code-error"
          role="alert"
          className="flex items-start gap-2 px-3 py-2.5 bg-error-container rounded-lg text-on-error-container text-sm"
        >
          <span aria-hidden="true" className="material-symbols-outlined text-[16px]! shrink-0 mt-0.5">error</span>
          <span>
            {error}
            {expired && (
              <>
                {" "}
                <Link href="/login" className="font-bold underline">
                  Ir a iniciar sesión
                </Link>
              </>
            )}
          </span>
        </div>
      )}

      <button
        type="submit"
        disabled={isPending || expired}
        className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-primary to-primary-container text-white font-semibold text-base h-11 py-3 rounded-lg shadow-md hover:brightness-110 hover:shadow-lg active:scale-[0.98] transition-all duration-200 disabled:opacity-70 disabled:cursor-not-allowed disabled:active:scale-100"
      >
        {isPending ? (
          <>
            <span aria-hidden="true" className="material-symbols-outlined text-[20px]! animate-spin">
              progress_activity
            </span>
            Verificando…
          </>
        ) : (
          "Entrar"
        )}
      </button>

      <div className="text-center">
        <button
          type="button"
          onClick={switchMethod}
          disabled={isPending}
          className="inline-flex items-center h-11 text-sm font-bold text-primary hover:underline disabled:opacity-60"
        >
          {method === "totp" ? "¿No tienes tu teléfono? Usa un código de respaldo" : "Usar el código de la app"}
        </button>
        <p className="text-xs text-on-surface-variant">
          ¿Perdiste el teléfono y los códigos? Escribe al administrador de Morecedont.
        </p>
      </div>
    </form>
  )
}
