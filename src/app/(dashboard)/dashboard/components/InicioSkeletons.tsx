// Esqueletos de Inicio: tienen la forma de lo que va a llegar, para que la página no salte.
// Los usan la página (cada sección en su Suspense) y loading.tsx.

const block = "animate-pulse rounded bg-surface-container"

export function HeaderSkeleton() {
  return (
    <div className="flex flex-col gap-5 pb-1 pt-2" aria-hidden="true">
      <div className="flex flex-col gap-2">
        <div className={`h-3.5 w-48 ${block}`} />
        <div className={`h-9 w-72 max-w-full ${block}`} />
        <div className={`h-4 w-80 max-w-full ${block}`} />
      </div>
      <div className="flex flex-wrap gap-2.5">
        <div className={`h-11.5 w-full rounded-[14px] md:max-w-115 md:flex-1 ${block}`} />
        <div className={`h-11.5 w-36 rounded-[14px] ${block}`} />
        <div className={`h-11.5 w-40 rounded-[14px] ${block}`} />
      </div>
    </div>
  )
}

export function StatCardsSkeleton() {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex min-h-49 flex-col gap-3 rounded-[20px] bg-surface-container-lowest p-5">
          <div className="flex items-center justify-between">
            <div className={`h-3.5 w-32 ${block}`} />
            <div className={`h-9 w-9 rounded-xl ${block}`} />
          </div>
          <div className={`h-12 w-24 ${block}`} />
          <div className="mt-auto flex flex-col gap-2">
            <div className={`h-2 w-full rounded-full ${block}`} />
            <div className={`h-3 w-3/4 ${block}`} />
          </div>
        </div>
      ))}
    </div>
  )
}

export function AgendaSkeleton() {
  return (
    <div className="flex min-w-0 flex-[1_1_340px] flex-col gap-3.5 rounded-[20px] bg-surface-container-lowest p-5.5" aria-hidden="true">
      <div className="flex items-center justify-between">
        <div className={`h-5 w-32 ${block}`} />
        <div className={`h-4 w-20 ${block}`} />
      </div>
      {[0, 1].map((i) => (
        <div key={i} className="grid grid-cols-[4rem_0.875rem_minmax(0,1fr)] items-start gap-x-3">
          <div className={`ml-auto mt-3 h-4 w-12 ${block}`} />
          <div className={`mt-4 h-3.5 w-3.5 rounded-full ${block}`} />
          <div className={`h-20 rounded-2xl ${block}`} />
        </div>
      ))}
      <div className={`mt-auto h-11.5 w-full rounded-[14px] ${block}`} />
    </div>
  )
}

export function RecentPatientsSkeleton() {
  return (
    <div className="flex min-w-0 flex-[1.6_1_520px] flex-col rounded-[20px] bg-surface-container-lowest pb-3 pt-2" aria-hidden="true">
      <div className="flex items-center justify-between px-6 pb-3 pt-4">
        <div className={`h-5 w-40 ${block}`} />
        <div className={`h-4 w-16 ${block}`} />
      </div>
      {[0, 1, 2, 3].map((i) => (
        <div key={i} className="flex items-center gap-3 px-6 py-3.5">
          <div className={`h-10 w-10 shrink-0 rounded-[13px] ${block}`} />
          <div className="flex-1 space-y-1.5">
            <div className={`h-3.5 w-40 max-w-full ${block}`} />
            <div className={`h-3 w-24 ${block}`} />
          </div>
          <div className={`hidden h-4 w-28 md:block ${block}`} />
          <div className={`h-5 w-16 rounded-full ${block}`} />
        </div>
      ))}
    </div>
  )
}

export function FrequentPatientsSkeleton() {
  return (
    <div className="flex flex-col gap-3.5 rounded-[20px] bg-surface-container-lowest px-6 pb-6 pt-5" aria-hidden="true">
      <div className="flex items-center justify-between">
        <div className="space-y-2">
          <div className={`h-5 w-36 ${block}`} />
          <div className={`h-3.5 w-52 ${block}`} />
        </div>
        <div className={`h-4 w-24 ${block}`} />
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className={`h-19 rounded-[18px] ${block}`} />
        ))}
      </div>
    </div>
  )
}
