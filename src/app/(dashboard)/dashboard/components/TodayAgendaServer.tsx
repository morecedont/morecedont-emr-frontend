import { getTodayAppointments } from "@/lib/data/today"
import TodayAgenda from "./TodayAgenda"

export default async function TodayAgendaServer({ doctorId }: { doctorId: string }) {
  const appointments = await getTodayAppointments(doctorId)
  return <TodayAgenda appointments={appointments} serverNow={new Date().getTime()} />
}
