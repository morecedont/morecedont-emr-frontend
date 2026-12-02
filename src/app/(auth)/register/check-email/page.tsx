import Link from "next/link"

export const metadata = {
  title: "Revisa tu correo — Morecedont",
}

export default function CheckEmailPage() {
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
          <div role="status" className="flex flex-col items-center text-center gap-3">
            <span className="material-symbols-filled text-primary text-[40px]">
              mark_email_unread
            </span>
            <h2 className="font-headline text-2xl font-bold text-on-surface tracking-tight">
              Revisa tu correo
            </h2>
            <p className="text-sm text-on-surface-variant">
              Te enviamos un enlace para confirmar tu correo. Ábrelo para terminar el
              registro; después, un administrador revisará tu solicitud.
            </p>
            <p className="text-sm text-on-surface-variant">
              Si no lo ves en unos minutos, revisa la carpeta de spam. El enlace vence en 24 horas.
            </p>
            <Link
              href="/login"
              className="mt-2 inline-flex items-center h-11 text-sm text-primary font-bold hover:underline"
            >
              Ir a iniciar sesión
            </Link>
          </div>
        </div>
      </main>
    </div>
  )
}
