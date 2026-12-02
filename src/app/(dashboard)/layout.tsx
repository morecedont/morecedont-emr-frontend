import { redirect } from "next/navigation"
import { requireActiveProfile, requireActiveProfileForTwoFactorSetup } from "@/lib/session"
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

  return (
    <DashboardShell
      doctorName={profile.full_name}
      doctorRole={profile.specialty ?? profile.role}
      isAdmin={profile.role === "admin"}
    >
      {children}
    </DashboardShell>
  )
}
