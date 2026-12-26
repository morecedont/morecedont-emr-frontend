export default function PatientsLoading() {
  return (
    <div className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
      {/* Encabezado */}
      <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between animate-pulse">
        <div className="space-y-2">
          <div className="h-4 w-24 rounded bg-surface-container" />
          <div className="h-8 w-36 rounded bg-surface-container" />
          <div className="h-4 w-56 rounded bg-surface-container" />
        </div>
        <div className="h-11 w-full rounded-lg bg-surface-container sm:w-44" />
      </div>

      <div className="grid items-start gap-5 min-[1200px]:grid-cols-[minmax(0,1fr)_24rem]">
        {/* Tarjeta de la lista */}
        <div className="flex min-w-0 flex-col rounded-3xl bg-surface-container-lowest shadow-sm animate-pulse">
          <div className="px-3.5 pt-3.5 sm:px-5 sm:pt-4">
            <div className="h-[3.25rem] w-full rounded-2xl bg-surface-container-low md:w-96" />
          </div>
          <div className="flex flex-wrap items-center gap-2.5 px-3.5 pt-3 sm:px-5 sm:pt-3.5">
            <div className="h-11 flex-1 basis-full rounded-2xl bg-surface-container-low sm:basis-64" />
            <div className="h-11 w-full rounded-xl bg-surface-container-low md:w-72" />
          </div>
          <div className="flex gap-2 overflow-hidden px-3.5 pb-1 pt-3 sm:px-5">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="h-11 w-28 shrink-0 rounded-xl bg-surface-container-low" />
            ))}
          </div>
          <div className="flex flex-col gap-0.5 px-1.5 pb-1 pt-1.5 sm:px-2.5">
            {[...Array(8)].map((_, i) => (
              <div key={i} className="flex min-h-[4.25rem] items-center gap-3 rounded-2xl p-2.5 sm:px-3">
                <div className="h-10 w-10 shrink-0 rounded-full bg-surface-container" />
                <div className="flex-1 space-y-1.5">
                  <div className="h-3.5 w-40 rounded bg-surface-container" />
                  <div className="h-3 w-56 max-w-full rounded bg-surface-container" />
                </div>
                <div className="hidden h-6 w-24 rounded-full bg-surface-container md:block" />
                <div className="h-5 w-16 rounded-full bg-surface-container" />
              </div>
            ))}
          </div>
          <div className="flex items-center justify-between border-t border-outline-variant/30 px-4 py-3 sm:px-5">
            <div className="h-3.5 w-20 rounded bg-surface-container" />
            <div className="h-8 w-24 rounded-lg bg-surface-container" />
          </div>
        </div>

        {/* Resumen del paciente (solo desde 1200 px) */}
        <div className="hidden flex-col gap-4 rounded-3xl bg-surface-container-lowest p-5 shadow-sm animate-pulse min-[1200px]:flex">
          <div className="flex items-start gap-3.5">
            <div className="h-16 w-16 shrink-0 rounded-full bg-surface-container" />
            <div className="flex-1 space-y-2">
              <div className="h-5 w-40 rounded bg-surface-container" />
              <div className="h-3.5 w-48 rounded bg-surface-container" />
              <div className="h-5 w-20 rounded-full bg-surface-container" />
            </div>
          </div>
          <div className="h-20 rounded-2xl bg-surface-container-low" />
          <div className="h-20 rounded-2xl bg-surface-container-low" />
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex items-center gap-2.5">
              <div className="h-8 w-8 rounded-xl bg-surface-container" />
              <div className="space-y-1.5">
                <div className="h-3 w-16 rounded bg-surface-container" />
                <div className="h-3.5 w-32 rounded bg-surface-container" />
              </div>
            </div>
          ))}
          <div className="h-11 rounded-lg bg-surface-container" />
        </div>
      </div>
    </div>
  )
}
