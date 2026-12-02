"use client"

import { useState, useTransition } from "react"
import Link from "next/link"
import { verifyEmail } from "@/lib/actions/auth"

// El token se consume al tocar el botón (POST), no al abrir el link: así los
// antivirus de correo que abren los links no lo gastan.
export default function VerifyEmailForm({ token }: { token: string }) {
  const [isPending, startTransition] = useTransition()
  const [error, setError] = useState<string | null>(null)

  function handleClick() {
    setError(null)
    startTransition(async () => {
      const result = await verifyEmail(token)
      if (result?.error) setError(result.error)
      // En éxito la action inicia sesión y redirige.
    })
  }

  if (error) {
    return (
      <div role="alert" className="flex flex-col items-center text-center gap-3 py-4">
        <span className="material-symbols-outlined text-error text-[40px]">link_off</span>
        <p className="text-sm text-on-surface-variant">{error}</p>
        <Link
          href="/login"
          className="mt-2 inline-flex items-center h-11 text-sm text-primary font-bold hover:underline"
        >
          Ir a iniciar sesión
        </Link>
      </div>
    )
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={isPending}
      className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-primary to-primary-container text-white font-semibold text-base min-h-[44px] h-11 py-3 rounded-lg shadow-md hover:brightness-110 hover:shadow-lg active:scale-[0.98] transition-all duration-200 disabled:opacity-70 disabled:cursor-not-allowed disabled:active:scale-100"
    >
      {isPending ? (
        <>
          <span className="material-symbols-outlined text-[20px] animate-spin">progress_activity</span>
          Confirmando…
        </>
      ) : (
        <>
          Confirmar mi correo
          <span className="material-symbols-outlined text-[20px]">check</span>
        </>
      )}
    </button>
  )
}
