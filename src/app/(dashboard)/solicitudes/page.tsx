import { notFound, redirect } from "next/navigation"
import { requireActiveProfile } from "@/lib/session"
import { prisma } from "@/lib/prisma"
import { Prisma } from "@prisma/client"
import SolicitudCard from "./components/SolicitudCard"
import TwoFactorResetRow from "./components/TwoFactorResetRow"

export default async function SolicitudesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string | string[] }>
}) {
  const profile = await requireActiveProfile()
  if (!profile) redirect("/login")
  if (profile.role !== "admin") notFound()

  // Búsqueda de cuentas activas para reiniciar el 2FA (desde 2 letras, máximo 10).
  const { q } = await searchParams
  const query = typeof q === "string" ? q.trim().slice(0, 100) : ""
  const accounts =
    query.length >= 2
      ? await prisma.profiles.findMany({
          where: {
            status: "active",
            id: { not: profile.id },
            OR: [
              { full_name: { contains: query, mode: Prisma.QueryMode.insensitive } },
              { email: { contains: query, mode: Prisma.QueryMode.insensitive } },
            ],
          },
          orderBy: { full_name: "asc" },
          take: 10,
          select: { id: true, full_name: true, email: true, user: { select: { twoFactorEnabled: true } } },
        })
      : []

  const pending = await prisma.profiles.findMany({
    // Solo las que ya confirmaron el correo: las otras todavía no terminaron el registro.
    where: { status: "pending", role: "doctor", user: { emailVerified: true } },
    orderBy: { created_at: "asc" },
    select: {
      id: true,
      full_name: true,
      email: true,
      phone: true,
      license_number: true,
      specialty: true,
      created_at: true,
    },
  })

  return (
    <div className="px-4 lg:px-8 py-6 lg:py-8 max-w-4xl mx-auto">
      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-headline font-bold text-on-surface tracking-tight">
          Solicitudes de acceso
        </h1>
        <p className="text-sm text-on-surface-variant mt-1">
          Doctores que esperan activación y reinicio de la verificación en dos pasos.
        </p>
      </div>

      {/* Badge count */}
      {pending.length > 0 && (
        <div className="flex items-center gap-2 mb-6">
          <span className="inline-flex items-center gap-1.5 bg-primary/10 text-primary text-xs font-semibold px-3 py-1.5 rounded-full">
            <span className="material-symbols-outlined text-[14px]">pending</span>
            {pending.length} pendiente{pending.length !== 1 ? "s" : ""}
          </span>
        </div>
      )}

      {/* Empty state */}
      {pending.length === 0 && (
        <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/10 shadow-sm px-6 py-16 text-center">
          <span
            aria-hidden="true"
            className="material-symbols-outlined text-[48px] text-on-surface-variant/40 mb-4 block"
          >
            mark_email_read
          </span>
          <p className="text-on-surface font-medium">Sin solicitudes pendientes</p>
          <p className="text-sm text-on-surface-variant mt-1">
            Cuando un doctor se registre aparecerá aquí.
          </p>
        </div>
      )}

      {/* Cards */}
      <div className="space-y-4">
        {pending.map((doctor) => (
          <SolicitudCard
            key={doctor.id}
            id={doctor.id}
            fullName={doctor.full_name}
            email={doctor.email}
            phone={doctor.phone ?? null}
            licenseNumber={doctor.license_number ?? null}
            specialty={doctor.specialty ?? null}
            createdAt={doctor.created_at.toISOString()}
          />
        ))}
      </div>

      {/* Reinicio del 2FA */}
      <section aria-labelledby="two-factor-title" className="mt-12">
        <h2 id="two-factor-title" className="text-xl font-headline font-bold text-on-surface tracking-tight">
          Verificación en dos pasos
        </h2>
        <p className="text-sm text-on-surface-variant mt-1 mb-4">
          Si un doctor perdió el teléfono y sus códigos de respaldo, reinicia su verificación para
          que la configure de nuevo.
        </p>

        <form method="get" role="search" className="flex flex-col sm:flex-row gap-2 mb-4">
          <label htmlFor="q" className="sr-only">
            Buscar por nombre o correo
          </label>
          <input className="flex-1 min-w-0 text-base bg-surface-container-lowest border border-outline-variant/40 rounded-lg px-3 py-2.5 text-on-surface placeholder:text-outline/60 focus:outline-none focus:ring-2 focus:ring-primary/20 focus:border-primary transition-all"
            id="q"
            name="q"
            type="search"
            defaultValue={query}
            placeholder="Buscar por nombre o correo"
            autoComplete="off"
          />
          <button
            type="submit"
            className="h-11 px-6 flex items-center justify-center gap-2 border border-primary text-primary font-semibold text-sm rounded-lg hover:bg-primary/5 transition-colors"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[18px]!">search</span>
            Buscar
          </button>
        </form>

        {query.length === 1 && (
          <p className="text-sm text-on-surface-variant">Escribe al menos 2 letras.</p>
        )}
        {query.length >= 2 && accounts.length === 0 && (
          <p className="text-sm text-on-surface-variant">
            No hay cuentas activas que coincidan con &quot;{query}&quot;.
          </p>
        )}
        {accounts.length > 0 && (
          <ul className="space-y-3">
            {accounts.map((a) => (
              <TwoFactorResetRow
                key={a.id}
                id={a.id}
                fullName={a.full_name}
                email={a.email}
                twoFactorEnabled={!!a.user.twoFactorEnabled}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  )
}
