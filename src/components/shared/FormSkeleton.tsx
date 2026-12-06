const MAX_WIDTH = {
  "4xl": "max-w-4xl",
  "5xl": "max-w-5xl",
} as const

interface FormSkeletonProps {
  /** Pasos de la barra de progreso. 0 = sin barra (por ejemplo, editar paciente). */
  steps?: number
  size?: keyof typeof MAX_WIDTH
  label?: string
}

export default function FormSkeleton({
  steps = 0,
  size = "5xl",
  label = "Cargando formulario…",
}: FormSkeletonProps) {
  return (
    <div
      aria-busy="true"
      className={`p-4 sm:p-6 lg:p-8 ${MAX_WIDTH[size]} mx-auto animate-pulse`}
    >
      <span className="sr-only">{label}</span>

      {steps > 0 && (
        <div className="mb-8 sm:mb-10">
          {/* Mobile: contador de paso y barra */}
          <div className="flex items-center justify-between mb-4 md:hidden">
            <div className="h-3 w-20 bg-surface-container rounded" />
            <div className="h-4 w-32 bg-surface-container rounded" />
          </div>
          <div className="w-full h-1.5 bg-surface-container rounded-full md:hidden" />

          {/* Desktop: círculos de pasos con su conector */}
          <div className="hidden md:flex items-center justify-between">
            {Array.from({ length: steps }, (_, i) => (
              <div key={i} className="flex items-center flex-1">
                <div className="flex flex-col items-center gap-1.5 shrink-0">
                  <div className="w-9 h-9 rounded-full bg-surface-container" />
                  <div className="h-2.5 w-16 bg-surface-container rounded" />
                </div>
                {i < steps - 1 && (
                  <div className="flex-1 mx-2 h-[2px] rounded-full bg-surface-container -mt-5" />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="bg-surface-container-lowest rounded-xl shadow-sm border border-outline-variant/10 overflow-hidden">
        <div className="p-6 sm:p-8 border-b border-surface-container space-y-2">
          <div className="h-7 w-56 max-w-full bg-surface-container rounded" />
          <div className="h-4 w-72 max-w-full bg-surface-container rounded" />
        </div>
        <div className="p-6 sm:p-8">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i}>
                <div className="h-3 w-24 bg-surface-container rounded mb-2" />
                <div className="h-11 bg-surface-container rounded-lg" />
              </div>
            ))}
          </div>
          <div className="flex sm:justify-end mt-8">
            <div className="h-11 w-full sm:w-40 bg-surface-container rounded-lg" />
          </div>
        </div>
      </div>
    </div>
  )
}
