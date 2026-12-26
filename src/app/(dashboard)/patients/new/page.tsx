import { redirect } from "next/navigation"
import { requireActiveProfile } from "@/lib/session"
import { getUpcomingAppointments } from "@/lib/data/appointment-options"
import { getGoogleConnection } from "@/lib/google/calendar"
import PatientForm from "../components/PatientForm"

export default async function NewPatientPage() {
  const profile = await requireActiveProfile()
  if (!profile) redirect("/login")

  // Para "Agendar su primera cita" al terminar.
  const [connection, appointments] = await Promise.all([
    getGoogleConnection(profile.id),
    getUpcomingAppointments(profile.id),
  ])

  return (
    <PatientForm
      mode="new"
      doctorId={profile.id}
      isGoogleConnected={connection.status === "on"}
      appointments={appointments}
    />
  )
}
