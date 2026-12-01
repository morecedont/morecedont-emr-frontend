import { redirect } from "next/navigation"
import { requireActiveProfile } from "@/lib/session"
import NewPatientWizard from "./NewPatientWizard"

export default async function NewPatientPage() {
  const profile = await requireActiveProfile()
  if (!profile) redirect("/login")

  return <NewPatientWizard doctorId={profile.id} />
}
