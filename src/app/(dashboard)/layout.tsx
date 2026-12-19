import { redirect } from "next/navigation"
import { requireActiveProfile, requireActiveProfileForTwoFactorSetup } from "@/lib/session"
import { countPendingRequests } from "@/lib/data/pending-requests"
import { getSidebarData } from "@/lib/data/sidebar"
import DashboardShell from "./components/DashboardShell"

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const profile = await requireActiveProfile()

  if (!profile) {
    // Cuenta aprobada sin 2FA: a configurarlo, no a /login (que la mandaría de vuelta aquí).
    if (await requireActiveProfileForTwoFactorSetup()) redirect("/configurar-2fa")
    redirect("/login")
  }

  const isAdmin = profile.role === "admin"
  // Número del sidebar en "Solicitudes" (solo admins). Después lo actualiza el cliente.
  const pendingRequests = isAdmin ? await countPendingRequests() : 0
  // Lo del menú: citas de hoy y próxima cita. Después lo actualiza el cliente.
  const now = new Date()
  const sidebar = await getSidebarData(profile.id, now)

  return (
    <DashboardShell
      doctorName={profile.full_name}
      doctorRole={profile.specialty ?? (isAdmin ? "Administrador" : "Doctor")}
      isAdmin={isAdmin}
      pendingRequests={pendingRequests}
      sidebar={sidebar}
      serverNow={now.getTime()}
    >
      {children}
    </DashboardShell>
  )
}
