const WEEK_DAYS = [0, 1, 2, 3, 4, 5, 6]
// 5 semanas: la grilla real tiene entre 4 y 6 según el mes.
const GRID_CELLS = Array.from({ length: 35 }, (_, i) => i)

export default function AgendaLoading() {
  return (
    <div className="flex flex-col min-h-[calc(100vh-4rem)]" aria-busy="true">
      <span className="sr-only">Cargando agenda…</span>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4 bg-surface-container-low/40">
        <div className="flex items-center gap-3 sm:gap-4 flex-wrap">
          <h1 className="font-headline font-bold text-xl text-on-surface">Agenda</h1>
          <div className="w-44 h-11 bg-surface-container rounded-full animate-pulse" />
          <div className="w-24 h-7 bg-surface-container rounded-full animate-pulse" />
          <div className="w-11 sm:w-36 h-11 bg-surface-container rounded-lg animate-pulse" />
        </div>
        <div className="hidden md:flex items-center gap-2 animate-pulse">
          <div className="w-40 h-11 bg-surface-container rounded-lg" />
          <div className="w-36 h-11 bg-surface-container rounded-lg" />
        </div>
      </div>

      {/* Desktop: grilla mensual */}
      <div className="hidden md:flex flex-1 bg-surface-container-low/40 p-4">
        <div className="flex-1 min-w-0">
          <div className="bg-surface-container-lowest rounded-2xl overflow-hidden flex flex-col h-full min-h-[640px] animate-pulse">
            <div className="grid grid-cols-7 bg-surface-container-low/60">
              {WEEK_DAYS.map((d) => (
                <div key={d} className="py-3 flex justify-center">
                  <div className="w-8 h-3 bg-surface-container rounded" />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 flex-1">
              {GRID_CELLS.map((i) => (
                <div
                  key={i}
                  className="min-h-[112px] p-2 border-b border-r border-outline-variant/10"
                >
                  <div className="w-5 h-3 bg-surface-container rounded ml-1" />
                  {i % 3 !== 0 && (
                    <div className="mt-2 flex flex-col gap-1">
                      <div className="w-full h-7 bg-surface-container rounded-md" />
                      {i % 4 === 0 && <div className="w-full h-7 bg-surface-container rounded-md" />}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Mobile: lista por día */}
      <div className="md:hidden flex-1 pt-4">
        <div className="flex flex-col gap-8 px-4 pb-28">
          {[0, 1].map((d) => (
            <section key={d} className="animate-pulse">
              <header className="mb-4 space-y-2">
                <div className="w-48 h-6 bg-surface-container rounded" />
                <div className="w-28 h-4 bg-surface-container rounded" />
              </header>
              <div className="flex flex-col gap-4">
                {[0, 1].map((c) => (
                  <div
                    key={c}
                    className="bg-surface-container-lowest rounded-xl p-4 border-l-4 border-surface-container"
                  >
                    <div className="flex justify-between items-start mb-2">
                      <div className="space-y-2">
                        <div className="w-28 h-4 bg-surface-container rounded" />
                        <div className="w-40 h-5 bg-surface-container rounded" />
                      </div>
                      <div className="w-20 h-6 bg-surface-container rounded-full" />
                    </div>
                    <div className="w-44 h-4 bg-surface-container rounded" />
                    <div className="w-32 h-3 bg-surface-container rounded mt-2" />
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  )
}
