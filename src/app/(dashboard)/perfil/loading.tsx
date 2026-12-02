export default function ProfileLoading() {
  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
      <div className="space-y-2 animate-pulse">
        <div className="h-7 w-28 bg-surface-container rounded" />
        <div className="h-4 w-64 max-w-full bg-surface-container rounded" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 min-w-0">
          <div className="bg-surface-container-lowest rounded-xl p-4 sm:p-6 shadow-sm border border-outline-variant/10 animate-pulse">
            <div className="h-4 w-36 bg-surface-container rounded mb-6" />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className={i === 0 || i === 1 || i === 4 ? "md:col-span-2" : ""}>
                  <div className="h-3 w-24 bg-surface-container rounded mb-2" />
                  <div className="h-11 bg-surface-container rounded-lg" />
                </div>
              ))}
            </div>
            <div className="flex sm:justify-end mt-6">
              <div className="h-11 w-full sm:w-40 bg-surface-container rounded-lg" />
            </div>
          </div>
        </div>

        <div className="space-y-6 min-w-0">
          {[0, 1].map((i) => (
            <div
              key={i}
              className="bg-surface-container-lowest rounded-xl p-4 sm:p-6 shadow-sm border border-outline-variant/10 animate-pulse"
            >
              <div className="h-4 w-32 bg-surface-container rounded mb-4" />
              <div className="h-4 w-44 max-w-full bg-surface-container rounded mb-4" />
              <div className="h-11 bg-surface-container rounded-lg" />
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
