import { prisma } from "@/lib/prisma"
import { patientStatus } from "@/lib/patient-rules"
import { VENEZUELA_TIME_ZONE } from "@/lib/venezuela-time"
import RecentPatientsTable, { type RecentPatient } from "./RecentPatientsTable"

// "14 dic 2026", con el día de Venezuela (el servidor corre en UTC).
const DATE_FORMAT = new Intl.DateTimeFormat("es", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: VENEZUELA_TIME_ZONE,
})

function formatDate(date: Date | null | undefined): string {
  return date ? DATE_FORMAT.format(date) : "Sin visitas"
}

export default async function RecentPatientsServer({ doctorId }: { doctorId: string }) {
  const raw = await prisma.patients.findMany({
    relationLoadStrategy: "join",
    where: { current_doctor_id: doctorId },
    include: {
      medical_histories: {
        orderBy: { created_at: "desc" },
        take: 1,
        include: {
          treatment_items: {
            orderBy: { item_number: "asc" },
            take: 1,
          },
        },
      },
    },
    orderBy: { created_at: "desc" },
    take: 4,
  })

  const patients: RecentPatient[] = raw.map((p) => {
    const lastHistory = p.medical_histories[0] ?? null
    const lastVisitDate = lastHistory?.created_at ?? null
    return {
      id: p.id,
      fullName: p.full_name,
      idNumber: p.id_number ?? null,
      lastVisit: formatDate(lastVisitDate),
      procedure: lastHistory?.treatment_items[0]?.description ?? null,
      status: patientStatus(p.status, lastVisitDate),
    }
  })

  return <RecentPatientsTable patients={patients} />
}
