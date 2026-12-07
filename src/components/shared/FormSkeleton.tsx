const MAX_WIDTH = {
  "4xl": "max-w-4xl",
  "5xl": "max-w-5xl",
} as const

interface FormSkeletonProps {
  /** Pasos de la barra de progreso. 0 = sin barra (por ejemplo, editar paciente). */
  steps?: number
  size?: keyof typeof MAX_WIDTH
  label?: string
  /** Fondo de página `bg-surface-container-low`, para las páginas que lo tienen (editar paciente, editar historia). */
  tinted?: boolean
  /** Ruta de navegación arriba del formulario (Pacientes › nombre › Editar datos). */
  breadcrumb?: boolean
  /** Fila de título con el botón Cancelar, arriba de la barra de pasos (editar historia). */
  header?: boolean
}

export default function FormSkeleton({
  steps = 0,
  size = "5xl",
  label = "Cargando formulario…",
  tinted = false,
  breadcrumb = false,
  header = false,
}: FormSkeletonProps) {
  const maxWidth = MAX_WIDTH[size]

  return (
    <div aria-busy="true" className={tinted ? "min-h-screen bg-surface-container-low" : undefined}>
      <span className="sr-only">{label}</span>

      {breadcrumb && (
        <div className="px-4 sm:px-6 lg:px-8 pt-4 pb-2">
          <div className={`h-4 flex items-center gap-1.5 ${maxWidth} mx-auto animate-pulse`}>
            <div className="w-16 h-3 bg-surface-container rounded" />
            <div className="w-3 h-3 bg-surface-container rounded" />
            <div className="w-28 h-3 bg-surface-container rounded" />
            <div className="w-3 h-3 bg-surface-container rounded" />
            <div className="w-20 h-3 bg-surface-container rounded" />
          </div>
        </div>
      )}

      <div className={`p-4 sm:p-6 lg:p-8 ${maxWidth} mx-auto animate-pulse`}>
        {header && (
          <div className="flex items-center justify-between gap-4 mb-6">
            <div className="space-y-1.5 min-w-0">
              <div className="h-7 w-56 max-w-full bg-surface-container rounded" />
              <div className="h-4 w-48 max-w-full bg-surface-container rounded" />
            </div>
            <div className="h-9 w-28 shrink-0 bg-surface-container rounded-lg" />
          </div>
        )}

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
    </div>
  )
}
