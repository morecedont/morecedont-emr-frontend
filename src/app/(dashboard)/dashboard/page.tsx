import { Suspense } from "react"
import { redirect } from "next/navigation"
import { requireActiveProfile } from "@/lib/session"
import InicioHeaderServer from "./components/InicioHeaderServer"
import StatCardsServer from "./components/StatCardsServer"
import TodayAgendaServer from "./components/TodayAgendaServer"
import RecentPatientsServer from "./components/RecentPatientsServer"
import FrequentPatientsServer from "./components/FrequentPatientsServer"
import {
  AgendaSkeleton,
  FrequentPatientsSkeleton,
  HeaderSkeleton,
  RecentPatientsSkeleton,
  StatCardsSkeleton,
} from "./components/InicioSkeletons"

export default async function DashboardPage() {
  const profile = await requireActiveProfile()
  if (!profile) redirect("/login")

  return (
    <div className="flex flex-col gap-4 p-3.5 md:p-2 md:pb-6">
      <Suspense fallback={<HeaderSkeleton />}>
        <InicioHeaderServer doctorId={profile.id} fullName={profile.full_name} />
      </Suspense>

      <Suspense fallback={<StatCardsSkeleton />}>
        <StatCardsServer doctorId={profile.id} />
      </Suspense>

      <div className="flex flex-wrap items-stretch gap-4">
        <Suspense fallback={<AgendaSkeleton />}>
          <TodayAgendaServer doctorId={profile.id} />
        </Suspense>
        <Suspense fallback={<RecentPatientsSkeleton />}>
          <RecentPatientsServer doctorId={profile.id} />
        </Suspense>
      </div>

      <Suspense fallback={<FrequentPatientsSkeleton />}>
        <FrequentPatientsServer doctorId={profile.id} />
      </Suspense>
    </div>
  )
}
