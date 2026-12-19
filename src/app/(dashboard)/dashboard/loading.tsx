import {
  AgendaSkeleton,
  FrequentPatientsSkeleton,
  HeaderSkeleton,
  RecentPatientsSkeleton,
  StatCardsSkeleton,
} from "./components/InicioSkeletons"

export default function DashboardLoading() {
  return (
    <div className="flex flex-col gap-4 p-3.5 md:p-2 md:pb-6">
      <HeaderSkeleton />
      <StatCardsSkeleton />
      <div className="flex flex-wrap items-stretch gap-4">
        <AgendaSkeleton />
        <RecentPatientsSkeleton />
      </div>
      <FrequentPatientsSkeleton />
    </div>
  )
}
