/** Silueta de la historia clínica: la usan `loading.tsx` de la historia y de `history/new`. */
export default function HistorySkeleton({ label }: { label: string }) {
  return (
    <div className="min-h-screen bg-surface-container-low" aria-busy="true">
      <span className="sr-only">{label}</span>

      {/* Breadcrumb */}
      <div className="px-4 sm:px-6 lg:px-8 pt-4 pb-2">
        <div className="flex items-center gap-1.5 max-w-7xl mx-auto animate-pulse">
          <div className="w-16 h-3 bg-surface-container rounded" />
          <div className="w-3 h-3 bg-surface-container rounded" />
          <div className="w-28 h-3 bg-surface-container rounded" />
          <div className="w-3 h-3 bg-surface-container rounded" />
          <div className="w-24 h-3 bg-surface-container rounded" />
        </div>
      </div>

      {/* Header */}
      <div className="bg-surface border-b border-outline/10 px-4 sm:px-6 lg:px-8 py-4">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center gap-4 animate-pulse">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div className="w-10 h-10 rounded-full bg-surface-container shrink-0" />
            <div className="space-y-2">
              <div className="w-40 h-5 bg-surface-container rounded" />
              <div className="flex flex-wrap items-center gap-2">
                <div className="w-20 h-5 rounded-full bg-surface-container" />
                <div className="w-24 h-4 bg-surface-container rounded" />
                <div className="w-16 h-5 rounded-full bg-surface-container" />
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <div className="w-10 sm:w-28 h-9 bg-surface-container rounded-lg" />
            <div className="w-10 sm:w-36 h-9 bg-surface-container rounded-lg" />
          </div>
        </div>
      </div>

      <div className="pb-12">
        {/* Tab bar */}
        <div className="bg-surface border-b border-outline/10">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex gap-2 py-3 overflow-hidden animate-pulse">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="w-32 h-8 shrink-0 bg-surface-container rounded-full" />
              ))}
            </div>
          </div>
        </div>

        {/* Tab content */}
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 animate-pulse">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="bg-surface-container-lowest rounded-xl p-5 space-y-3">
                <div className="flex items-start justify-between">
                  <div className="w-8 h-8 rounded-lg bg-surface-container" />
                  <div className="w-24 h-3 bg-surface-container rounded" />
                </div>
                <div className="w-full h-4 bg-surface-container rounded" />
                <div className="w-3/4 h-4 bg-surface-container rounded" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
