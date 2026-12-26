import Link from "next/link"
import { cookies } from "next/headers"
import AuthShell from "../../components/AuthShell"
import TwoFactorLoginForm from "./TwoFactorLoginForm"

export const metadata = {
  title: "Código de verificación — Morecedont",
}

// Segundo paso del login. Solo se llega aquí con la cookie del desafío 2FA que
// deja signIn (vence a los 10 minutos); sin ella hay que volver a empezar.
export default async function TwoFactorLoginPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string | string[] }>
}) {
  const { next } = await searchParams
  const store = await cookies()
  // "better-auth.two_factor", con "__Secure-" delante en https.
  const hasChallenge = store.getAll().some((c) => c.name.endsWith("better-auth.two_factor"))

  return (
    <AuthShell>
      {hasChallenge ? (
        <>
          <div className="flex flex-col items-center text-center gap-3 mb-7">
            <span aria-hidden="true" className="material-symbols-filled text-primary text-[40px]">
              phonelink_lock
            </span>
            <h1 className="font-headline text-2xl font-bold text-on-surface tracking-tight">
              Verificación en dos pasos
            </h1>
            <p className="text-sm text-on-surface-variant">
              Abre tu app de autenticación y escribe el código de 6 dígitos de Morecedont.
            </p>
          </div>
          <TwoFactorLoginForm next={typeof next === "string" ? next : undefined} />
        </>
      ) : (
        <div role="alert" className="flex flex-col items-center text-center gap-3">
          <span aria-hidden="true" className="material-symbols-outlined text-error text-[40px]">
            timer_off
          </span>
          <h1 className="font-headline text-xl font-bold text-on-surface tracking-tight">
            Vuelve a iniciar sesión
          </h1>
          <p className="text-sm text-on-surface-variant">
            Pasaron más de 10 minutos o ya usaste este paso. Inicia sesión otra vez para recibir
            un pedido de código nuevo.
          </p>
          <Link
            href="/login"
            className="mt-2 inline-flex items-center h-11 text-sm text-primary font-bold hover:underline"
          >
            Ir a iniciar sesión
          </Link>
        </div>
      )}
    </AuthShell>
  )
}
