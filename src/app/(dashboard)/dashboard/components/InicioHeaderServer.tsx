import { getTodayAppointments } from "@/lib/data/today"
import InicioHeader from "./InicioHeader"

export default async function InicioHeaderServer({ doctorId, fullName }: { doctorId: string; fullName: string }) {
  const today = await getTodayAppointments(doctorId)

  return (
    <InicioHeader
      fullName={fullName}
      appointments={today.map((a) => ({ start: a.start, end: a.end }))}
      serverNow={new Date().getTime()}
    />
  )
}
