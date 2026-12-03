import Link from "next/link"
import VerifyCodeForm from "./VerifyCodeForm"
import { isValidEmail } from "@/lib/validation"

export const metadata = {
  title: "Confirma tu correo — Morecedont",
}

export default async function VerifyEmailCodePage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string | string[] }>
}) {
  const { email } = await searchParams
  const address = typeof email === "string" && isValidEmail(email) ? email.trim().toLowerCase() : ""

  return (
    <div className="bg-geometric min-h-screen flex items-center justify-center p-4 relative overflow-hidden">
      <div
        aria-hidden="true"
        className="hidden sm:block absolute -top-[10%] -left-[5%] w-64 sm:w-96 h-64 sm:h-96 rounded-full bg-brand-shape-b/20 blur-3xl pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="hidden sm:block absolute -bottom-[10%] -right-[5%] w-72 sm:w-[32rem] h-72 sm:h-[32rem] rounded-full bg-brand-shape-a/5 blur-3xl pointer-events-none"
      />

      <main className="w-full max-w-md relative z-10">
        <div className="flex flex-col items-center mb-10">
          <div className="w-14 h-14 bg-gradient-to-br from-primary to-primary-container rounded-xl flex items-center justify-center shadow-lg mb-4">
            <span className="material-symbols-filled text-white text-[28px]">
              medical_services
            </span>
          </div>
          <h1 className="font-headline text-[1.75rem] font-extrabold tracking-tight text-on-surface leading-none">
            Morecedont
          </h1>
          <p className="font-label text-[11px] text-secondary tracking-widest uppercase mt-1.5">
            Sonrisas Inteligentes
          </p>
        </div>

        <div className="glass-card border border-outline-variant/20 rounded-xl p-6 sm:p-8 shadow-2xl">
          {address ? (
            <>
              <div className="flex flex-col items-center text-center gap-3 mb-7">
                <span className="material-symbols-filled text-primary text-[40px]">
                  mark_email_unread
                </span>
                <h2 className="font-headline text-2xl font-bold text-on-surface tracking-tight">
                  Confirma tu correo
                </h2>
                <p className="text-sm text-on-surface-variant">
                  Te enviamos un código de 6 dígitos a{" "}
                  <span className="font-semibold text-on-surface break-all">{address}</span>.
                  Escríbelo aquí para terminar el registro.
                </p>
              </div>
              <VerifyCodeForm email={address} />
            </>
          ) : (
            <div role="alert" className="flex flex-col items-center text-center gap-3">
              <span className="material-symbols-outlined text-error text-[40px]">link_off</span>
              <p className="text-sm text-on-surface-variant">
                No sabemos a qué correo enviar el código. Inicia sesión con tu correo y
                contraseña y te enviaremos uno nuevo.
              </p>
              <Link
                href="/login"
                className="mt-2 inline-flex items-center h-11 text-sm text-primary font-bold hover:underline"
              >
                Ir a iniciar sesión
              </Link>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}
