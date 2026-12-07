// Barra de progreso fina. El ancho del relleno sale de un dato, así que va como
// atributo de un <rect> de SVG en vez de un estilo en línea, que el design
// system no permite. Sirve en Server y en Client Components.

interface ProgressTrackProps {
  value: number
  max?: number
  label?: string
  trackClassName?: string
  fillClassName?: string
}

export default function ProgressTrack({
  value,
  max = 100,
  label,
  trackClassName = "bg-surface-container",
  fillClassName = "fill-primary",
}: ProgressTrackProps) {
  const percent = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0

  return (
    <div
      role="progressbar"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(percent)}
      aria-label={label}
      className={`h-1.5 w-full rounded-full overflow-hidden ${trackClassName}`}
    >
      <svg className="block h-full w-full" aria-hidden="true" focusable="false">
        <rect
          width={`${percent}%`}
          height="100%"
          rx="3"
          className={`transition-all duration-500 ${fillClassName}`}
        />
      </svg>
    </div>
  )
}
