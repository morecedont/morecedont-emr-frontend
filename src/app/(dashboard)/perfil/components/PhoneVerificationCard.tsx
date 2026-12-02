"use client"

import { useEffect, useState, useTransition } from "react"
import { sendPhoneCode, verifyPhoneCode } from "@/lib/actions/profile"

const RESEND_WAIT_SECONDS = 60

export default function PhoneVerificationCard({
  phone,
  phoneVerified,
}: {
  phone: string
  phoneVerified: boolean
}) {
  const [isSending, startSend] = useTransition()
  const [isVerifying, startVerify] = useTransition()
  const [codeSent, setCodeSent] = useState(false)
  const [code, setCode] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [wait, setWait] = useState(0)

  // Si cambia el teléfono (se guardó otro), el código pedido ya no sirve.
  const [lastPhone, setLastPhone] = useState(phone)
  if (phone !== lastPhone) {
    setLastPhone(phone)
    setCodeSent(false)
    setCode("")
    setError(null)
    setWait(0)
  }

  useEffect(() => {
    if (wait <= 0) return
    const id = setTimeout(() => setWait((w) => w - 1), 1000)
    return () => clearTimeout(id)
  }, [wait])

  function handleSend() {
    setError(null)
    startSend(async () => {
      const result = await sendPhoneCode()
      if (result.error) {
        setError(result.error)
        return
      }
      setCodeSent(true)
      setCode("")
      setWait(RESEND_WAIT_SECONDS)
    })
  }

  function handleVerify(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError(null)
    if (!/^\d{6}$/.test(code)) {
      setError("El código tiene 6 dígitos.")
      return
    }
    startVerify(async () => {
      const result = await verifyPhoneCode(code)
      if (result.error) setError(result.error)
      // En éxito la página se vuelve a renderizar con el teléfono verificado.
    })
  }

  return (
    <section className="bg-surface-container-lowest rounded-xl p-4 sm:p-6 shadow-sm border border-outline-variant/10">
      <h2 className="text-sm font-bold font-headline uppercase tracking-tight text-on-surface mb-4">
        Verificar teléfono
      </h2>

      {phoneVerified ? (
        <div role="status" className="flex items-start gap-3">
          <span className="material-symbols-filled text-green-700 text-[24px] shrink-0">verified</span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-on-surface">Tu teléfono está verificado.</p>
            <p className="text-sm text-secondary break-all">{phone}</p>
          </div>
        </div>
      ) : !phone ? (
        <p className="text-sm text-secondary">
          Guarda tu teléfono en tus datos personales para poder verificarlo.
        </p>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-secondary">
            Te enviaremos un código por WhatsApp a{" "}
            <span className="font-semibold text-on-surface break-all">{phone}</span>.
          </p>

          {codeSent && (
            <form onSubmit={handleVerify} className="space-y-3" noValidate>
              <div>
                <label
                  htmlFor="phone-code"
                  className="block text-xs font-bold text-secondary uppercase tracking-wider mb-2"
                >
                  Código de WhatsApp
                </label>
                <input className="w-full text-base text-center font-headline font-bold tracking-[0.5em] bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-3 py-2.5 text-on-surface placeholder:text-outline/40 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all disabled:opacity-60"
                  id="phone-code"
                  name="code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  placeholder="000000"
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  required
                  aria-required="true"
                  aria-invalid={!!error}
                  aria-describedby={error ? "phone-code-error" : "phone-code-help"}
                  disabled={isVerifying}
                />
                <p id="phone-code-help" className="text-xs text-secondary mt-1">
                  Vence en 10 minutos. Tienes 3 intentos.
                </p>
              </div>
              <button
                type="submit"
                disabled={isVerifying}
                className="w-full h-11 px-6 flex items-center justify-center gap-2 bg-gradient-to-br from-primary to-primary-container text-white font-semibold text-sm rounded-lg shadow-md hover:brightness-110 active:scale-[0.98] transition-all disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isVerifying ? (
                  <>
                    <span className="material-symbols-outlined text-[18px] animate-spin">progress_activity</span>
                    Verificando…
                  </>
                ) : (
                  "Confirmar código"
                )}
              </button>
            </form>
          )}

          {error && (
            <div
              id="phone-code-error"
              role="alert"
              className="flex items-center gap-2 px-3 py-2.5 bg-error-container rounded-lg text-on-error-container text-sm"
            >
              <span className="material-symbols-outlined text-[16px] shrink-0">error</span>
              <span>{error}</span>
            </div>
          )}

          {codeSent ? (
            <button
              type="button"
              onClick={handleSend}
              disabled={wait > 0 || isSending || isVerifying}
              className="w-full h-11 px-4 flex items-center justify-center gap-2 text-sm font-semibold text-secondary rounded-lg hover:bg-surface-container transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {wait > 0 ? `Pedir otro código en ${wait} s` : isSending ? "Enviando…" : "Pedir otro código"}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSend}
              disabled={isSending}
              className="w-full h-11 px-6 flex items-center justify-center gap-2 border border-primary text-primary font-semibold text-sm rounded-lg hover:bg-primary/5 transition-colors disabled:opacity-50"
            >
              {isSending ? (
                <>
                  <span className="material-symbols-outlined text-[18px] animate-spin">progress_activity</span>
                  Enviando…
                </>
              ) : (
                <>
                  <span className="material-symbols-outlined text-[18px]">chat</span>
                  Enviar código por WhatsApp
                </>
              )}
            </button>
          )}
        </div>
      )}
    </section>
  )
}
