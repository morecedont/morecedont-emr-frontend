// Silueta del formulario del paciente (Nuevo y Editar) mientras carga.
export default function PatientFormSkeleton({ label }: { label: string }) {
  return (
    <div aria-busy="true" className="mx-auto max-w-7xl p-4 sm:p-6 lg:p-8">
      <span className="sr-only">{label}</span>
      <div className="animate-pulse">
        <div className="h-11 w-24 rounded-lg bg-surface-container" />
        <div className="mb-6 mt-4 space-y-2">
          <div className="h-8 w-64 max-w-full rounded bg-surface-container" />
          <div className="h-4 w-80 max-w-full rounded bg-surface-container" />
        </div>
        <div className="grid grid-cols-1 items-start gap-4 min-[1200px]:grid-cols-[16rem_minmax(0,1fr)]">
          <div className="hidden h-72 rounded-3xl bg-surface-container-lowest min-[1200px]:block" />
          <div className="flex w-full max-w-4xl flex-col gap-4">
            {[6, 3, 3].map((fields, section) => (
              <div key={section} className="rounded-3xl bg-surface-container-lowest p-4 shadow-sm sm:p-6">
                <div className="mb-5 h-8 w-48 rounded bg-surface-container" />
                <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                  {Array.from({ length: fields }, (_, i) => (
                    <div key={i}>
                      <div className="mb-2 h-3 w-24 rounded bg-surface-container" />
                      <div className="h-12 rounded-lg bg-surface-container" />
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
