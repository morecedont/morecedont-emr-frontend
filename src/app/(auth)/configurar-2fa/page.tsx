import { redirect } from "next/navigation"
import { getSession, requireActiveProfileForTwoFactorSetup } from "@/lib/session"
import AuthShell from "../components/AuthShell"
import TwoFactorSetupFlow from "./TwoFactorSetupFlow"

export const metadata = {
  title: "Configura la verificación en dos pasos — Morecedont",
}

// Obligatoria para toda cuenta activa sin 2FA: el proxy la manda aquí desde
// cualquier otra pantalla hasta que termine.
export default async function TwoFactorSetupPage() {
  const profile = await requireActiveProfileForTwoFactorSetup()
  if (!profile) redirect("/login")
  const session = await getSession()

  return (
    <AuthShell>
      <TwoFactorSetupFlow
        email={profile.email}
        alreadyEnabled={!!session?.user.twoFactorEnabled}
      />
    </AuthShell>
  )
}
