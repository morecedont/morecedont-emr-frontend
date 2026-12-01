import { redirect } from "next/navigation"
import { requireActiveProfile } from "@/lib/session"
import DashboardShell from "./components/DashboardShell"

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const profile = await requireActiveProfile()

  if (!profile) {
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
