export default function SolicitudesLoading() {
  return (
    <div className="px-4 lg:px-8 py-6 lg:py-8 max-w-4xl mx-auto" aria-busy="true">
      <span className="sr-only">Cargando solicitudes…</span>

      {/* Header */}
      <div className="mb-8">
        <h1 className="text-2xl font-headline font-bold text-on-surface tracking-tight">
          Solicitudes de acceso
        </h1>
        <p className="text-sm text-on-surface-variant mt-1">
          Doctores que esperan activación y reinicio de la verificación en dos pasos.
        </p>
      </div>

      {/* Badge count */}
      <div className="flex items-center gap-2 mb-6 animate-pulse">
        <div className="w-28 h-7 bg-surface-container rounded-full" />
      </div>

      {/* Cards */}
      <div className="space-y-4">
        {[0, 1, 2].map((i) => (
          <div
            key={i}
            className="bg-surface-container-lowest rounded-2xl border border-outline-variant/10 shadow-sm overflow-hidden animate-pulse"
          >
            <div className="px-5 py-5">
              <div className="flex items-start gap-4">
                <div className="w-12 h-12 rounded-full bg-surface-container shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                    <div className="w-44 h-5 bg-surface-container rounded" />
                    <div className="w-24 h-3 bg-surface-container rounded" />
                  </div>
                  <div className="w-28 h-4 bg-surface-container rounded mt-1.5" />
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-y-2 gap-x-6">
                    <div className="w-48 h-4 bg-surface-container rounded" />
                    <div className="w-32 h-4 bg-surface-container rounded" />
                    <div className="w-36 h-4 bg-surface-container rounded" />
                  </div>
                </div>
              </div>
              <div className="mt-4 flex items-center gap-3 justify-end">
                <div className="w-24 h-11 bg-surface-container rounded-xl" />
                <div className="w-28 h-11 bg-surface-container rounded-xl" />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Reinicio del 2FA */}
      <section className="mt-12">
        <h2 className="text-xl font-headline font-bold text-on-surface tracking-tight">
          Verificación en dos pasos
        </h2>
        <p className="text-sm text-on-surface-variant mt-1 mb-4">
          Si un doctor perdió el teléfono y sus códigos de respaldo, reinicia su verificación para
          que la configure de nuevo.
        </p>
        <div className="flex flex-col sm:flex-row gap-2 mb-4 animate-pulse">
          <div className="flex-1 h-11 bg-surface-container rounded-lg" />
          <div className="h-11 w-full sm:w-32 bg-surface-container rounded-lg" />
        </div>
      </section>
    </div>
  )
}
