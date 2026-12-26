import { getSessionUserId } from "@/lib/session"
import { prisma } from "@/lib/prisma"
import { signOut } from "@/lib/actions/auth"
import AuthShell from "../components/AuthShell"

export const metadata = {
  title: "Cuenta suspendida — Morecedont",
}

// Cuenta suspendida por un admin (suspendDoctor). proxy.ts manda aquí cualquier
// ruta de esa cuenta. Contenido mínimo: el diseño de esta pantalla va en el rediseño.
export default async function SuspendedAccountPage() {
  // Directo de la base, no del perfil cacheado: el estado acaba de cambiar.
  const userId = await getSessionUserId()
  const profile = userId
    ? await prisma.profiles.findUnique({ where: { id: userId }, select: { status: true, rejection_reason: true } })
    : null
  const reason = profile?.status === "suspended" ? profile.rejection_reason : null

  return (
    <AuthShell>
      <div role="alert" className="flex flex-col items-center text-center gap-3">
        <span aria-hidden="true" className="material-symbols-outlined text-error text-[40px]">
          block
        </span>
        <h1 className="font-headline text-2xl font-bold text-on-surface tracking-tight">
          Tu cuenta está suspendida
        </h1>
        <p className="text-sm text-on-surface-variant">
          Un administrador suspendió tu cuenta. Mientras esté suspendida no puedes ver pacientes ni
          hacer cambios.
        </p>
        {reason && (
          <p className="text-sm text-on-surface-variant">
            <span className="font-semibold text-on-surface">Motivo:</span> {reason}
          </p>
        )}
        <p className="text-sm text-on-surface-variant">
          Si crees que es un error, escríbenos a{" "}
          <a href="mailto:soporte@morecedont.online" className="text-primary font-semibold hover:underline">
            soporte@morecedont.online
          </a>
          .
        </p>
        <form action={signOut}>
          <button
            type="submit"
            className="inline-flex items-center h-11 text-sm font-semibold text-secondary hover:underline"
          >
            Cerrar sesión
          </button>
        </form>
      </div>
    </AuthShell>
  )
}
