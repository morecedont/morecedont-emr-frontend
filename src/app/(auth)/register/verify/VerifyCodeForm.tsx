"use client"

import { useEffect, useState, useTransition } from "react"
import { resendVerificationCode, verifyEmailCode } from "@/lib/actions/auth"

const RESEND_WAIT_SECONDS = 60

export default function VerifyCodeForm({ email }: { email: string }) {
  const [isPending, startTransition] = useTransition()
  const [isResending, startResend] = useTransition()
  const [code, setCode] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  // El código recién se mandó al llegar a esta pantalla: hay que esperar para pedir otro.
  const [wait, setWait] = useState(RESEND_WAIT_SECONDS)

  useEffect(() => {
    if (wait <= 0) return
    const id = setTimeout(() => setWait((w) => w - 1), 1000)
    return () => clearTimeout(id)
  }, [wait])

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    setNotice(null)
    if (!/^\d{6}$/.test(code)) {
      setError("El código tiene 6 dígitos.")
      return
    }
    startTransition(async () => {
      const result = await verifyEmailCode(email, code)
      if (result?.error) setError(result.error)
      // En éxito la action inicia sesión y redirige a /register/pending.
    })
  }

  function handleResend() {
    setError(null)
    setNotice(null)
    startResend(async () => {
      const result = await resendVerificationCode(email)
      if (result?.error) {
        setError(result.error)
        return
      }
      setCode("")
      setWait(RESEND_WAIT_SECONDS)
      setNotice("Te enviamos un código nuevo. El anterior ya no sirve.")
    })
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      <div className="space-y-1.5">
        <label
          htmlFor="code"
          className="block font-label text-sm font-semibold text-on-surface-variant"
        >
          Código de verificación
        </label>
        <input className="block w-full px-4 py-3 bg-surface-container-lowest border border-outline-variant/30 rounded-lg text-base text-center font-headline font-bold tracking-[0.5em] text-on-surface placeholder:text-outline/40 outline-none transition-all duration-200 focus:border-primary focus:ring-4 focus:ring-primary/10 disabled:opacity-60"
          id="code"
          name="code"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          required
          aria-required="true"
          aria-invalid={!!error}
          aria-describedby={error ? "code-error" : undefined}
          placeholder="000000"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
          disabled={isPending}
        />
        <p className="text-xs text-on-surface-variant">
          Vence en 10 minutos. Tienes 3 intentos por código.
        </p>
      </div>

      {error && (
        <div
          id="code-error"
          role="alert"
          className="flex items-center gap-2 px-3 py-2.5 bg-error-container rounded-lg text-on-error-container text-sm"
        >
          <span className="material-symbols-outlined text-[16px] shrink-0">error</span>
          <span>{error}</span>
        </div>
      )}

      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 px-3 py-2.5 bg-primary-fixed rounded-lg text-on-primary-fixed text-sm"
        >
          <span className="material-symbols-outlined text-[16px] shrink-0">check_circle</span>
          <span>{notice}</span>
        </div>
      )}

      <button
        type="submit"
        disabled={isPending}
        className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-primary to-primary-container text-white font-semibold text-base min-h-[44px] h-11 py-3 rounded-lg shadow-md hover:brightness-110 hover:shadow-lg active:scale-[0.98] transition-all duration-200 disabled:opacity-70 disabled:cursor-not-allowed disabled:active:scale-100"
      >
        {isPending ? (
          <>
            <span className="material-symbols-outlined text-[20px] animate-spin">
              progress_activity
            </span>
            Verificando…
          </>
        ) : (
          <>
            Confirmar correo
            <span className="material-symbols-outlined text-[20px]">check</span>
          </>
        )}
      </button>

      <div className="text-center">
        <button
          type="button"
          onClick={handleResend}
          disabled={wait > 0 || isResending || isPending}
          className="inline-flex items-center h-11 text-sm font-bold text-primary hover:underline disabled:text-outline disabled:no-underline disabled:cursor-not-allowed"
        >
          {wait > 0 ? `Pedir otro código en ${wait} s` : isResending ? "Enviando…" : "Pedir otro código"}
        </button>
        <p className="text-xs text-on-surface-variant">
          ¿No lo encuentras? Revisa la carpeta de spam.
        </p>
      </div>
    </form>
  )
}
