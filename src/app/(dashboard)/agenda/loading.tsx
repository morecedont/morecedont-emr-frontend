// Misma silueta que AgendaClient: encabezado, tarjeta de la semana y columna derecha.
const DAYS = [0, 1, 2, 3, 4, 5, 6]

export default function AgendaLoading() {
  return (
    <div className="flex flex-col gap-6 p-4 pb-28 sm:p-6 md:pb-6" aria-busy="true">
      <span className="sr-only">Cargando agenda…</span>

      <div className="flex flex-wrap items-end justify-between gap-4 animate-pulse">
        <div className="flex flex-col gap-2">
          <div className="h-3 w-24 rounded bg-surface-container" />
          <h1 className="font-headline text-2xl font-bold text-on-surface">Agenda</h1>
          <div className="h-4 w-52 rounded bg-surface-container" />
        </div>
        <div className="hidden items-center gap-2 md:flex">
          <div className="h-11 w-40 rounded-lg bg-surface-container" />
          <div className="h-11 w-36 rounded-lg bg-surface-container" />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="overflow-hidden rounded-xl border border-outline-variant/10 bg-surface-container-lowest shadow-sm animate-pulse">
          <div className="flex items-center gap-2 border-b border-outline-variant/20 px-3 py-2">
            <div className="h-11 w-16 rounded-lg bg-surface-container" />
            <div className="h-11 w-22 rounded-lg bg-surface-container" />
            <div className="h-5 w-44 flex-1 rounded bg-surface-container" />
            <div className="hidden h-11 w-40 rounded-lg bg-surface-container lg:block" />
          </div>
          <div className="grid grid-cols-7 border-b border-outline-variant/20 lg:hidden">
            {DAYS.map((d) => (
              <div key={d} className="flex min-h-14 flex-col items-center justify-center gap-1 py-2">
                <div className="h-3 w-6 rounded bg-surface-container" />
                <div className="h-8 w-8 rounded-full bg-surface-container" />
              </div>
            ))}
          </div>
          <div className="hidden grid-cols-[4.5rem_repeat(7,minmax(0,1fr))] border-b border-outline-variant/20 lg:grid">
            <span />
            {DAYS.map((d) => (
              <div key={d} className="flex flex-col items-center gap-1 py-2">
                <div className="h-3 w-8 rounded bg-surface-container" />
                <div className="h-9 w-9 rounded-full bg-surface-container" />
              </div>
            ))}
          </div>
          <div className="grid h-96 grid-cols-[4.5rem_minmax(0,1fr)] lg:h-[calc(100dvh-17rem)] lg:grid-cols-[4.5rem_repeat(7,minmax(0,1fr))]">
            <span />
            {DAYS.map((d) => (
              <div key={d} className={`border-l border-outline-variant/30 p-1 ${d > 0 ? "hidden lg:block" : ""}`}>
                {d % 2 === 0 && <div className="mt-16 h-16 rounded-lg bg-surface-container" />}
                {d % 3 === 1 && <div className="mt-32 h-12 rounded-lg bg-surface-container" />}
              </div>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-4 animate-pulse">
          <div className="h-72 rounded-xl bg-surface-container-lowest shadow-sm" />
          <div className="h-56 rounded-xl bg-surface-container-lowest shadow-sm" />
          <div className="h-16 rounded-xl bg-surface-container-lowest shadow-sm" />
        </div>
      </div>
    </div>
  )
}
