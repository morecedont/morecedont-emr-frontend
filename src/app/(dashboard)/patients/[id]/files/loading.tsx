export default function PatientFilesLoading() {
  return (
    <div className="min-h-screen bg-surface-container-low" aria-busy="true">
      <span className="sr-only">Cargando archivos…</span>

      {/* Breadcrumb */}
      <div className="px-4 sm:px-6 lg:px-8 pt-4 pb-2">
        <div className="flex items-center gap-1.5 animate-pulse">
          <div className="w-16 h-3 bg-surface-container rounded" />
          <div className="w-3 h-3 bg-surface-container rounded" />
          <div className="w-24 h-3 bg-surface-container rounded" />
          <div className="w-3 h-3 bg-surface-container rounded" />
          <div className="w-14 h-3 bg-surface-container rounded" />
        </div>
      </div>

      <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div className="space-y-2 animate-pulse">
          <div className="w-64 h-7 bg-surface-container rounded" />
          <div className="w-52 h-4 bg-surface-container rounded" />
        </div>

        {/* Filter row: Todos / Imágenes / PDFs / DICOM */}
        <div className="flex items-center gap-2 overflow-x-auto pb-1 animate-pulse">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="w-24 h-8 shrink-0 bg-surface-container rounded-full" />
          ))}
        </div>

        {/* Group */}
        <div>
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4 animate-pulse">
            <div className="flex flex-wrap items-center gap-2 sm:gap-3">
              <div className="w-48 h-4 bg-surface-container rounded" />
              <div className="w-24 h-5 bg-surface-container rounded-full" />
              <div className="w-16 h-3 bg-surface-container rounded" />
            </div>
            <div className="w-20 h-3 bg-surface-container rounded" />
          </div>

          {/* File grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4 animate-pulse">
            {[...Array(10)].map((_, i) => (
              <div
                key={i}
                className="bg-surface-container-lowest rounded-xl border border-outline-variant/10 overflow-hidden"
              >
                <div className="aspect-square bg-surface-container" />
                <div className="p-2.5 flex flex-col gap-2">
                  <div className="space-y-1.5">
                    <div className="w-full h-3 bg-surface-container rounded" />
                    <div className="w-20 h-2.5 bg-surface-container rounded" />
                  </div>
                  <div className="h-7 w-full bg-surface-container rounded-lg" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
