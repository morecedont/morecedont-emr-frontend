import { notFound, redirect } from "next/navigation"
import { requireActiveProfile } from "@/lib/session"
import { prisma } from "@/lib/prisma"
import { normalizeGender } from "@/lib/constants/patient"
import PatientForm from "../../components/PatientForm"

export default async function EditPatientPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const profile = await requireActiveProfile()
  if (!profile) redirect("/login")

  // Solo el doctor tratante edita la ficha.
  const patient = await prisma.patients.findUnique({ where: { id } })
  if (!patient || patient.current_doctor_id !== profile.id) notFound()

  return (
    <PatientForm
      key={id}
      mode="edit"
      patientId={id}
      patientName={patient.full_name}
      initial={{
        fullName: patient.full_name,
        idNumber: patient.id_number ?? "",
        dateOfBirth: patient.date_of_birth ? patient.date_of_birth.toISOString().slice(0, 10) : "",
        gender: normalizeGender(patient.gender),
        bloodType: patient.blood_type ?? "",
        occupation: patient.occupation ?? "",
        phone: patient.phone ?? "",
        email: patient.email ?? "",
        // Sin correo guardado se muestra marcado "No tiene correo".
        noEmail: !patient.email,
        address: patient.address ?? "",
        emergencyName: patient.emergency_contact_name ?? "",
        emergencyRelation: patient.emergency_contact_relation ?? "",
        emergencyPhone: patient.emergency_contact_phone ?? "",
      }}
    />
  )
}
