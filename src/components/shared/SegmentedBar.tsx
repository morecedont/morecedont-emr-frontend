// Barra dividida en tramos (por ejemplo, pacientes activos / primera visita / inactivos).
// El ancho de cada tramo sale de un dato, así que va como atributo de un <rect> de SVG
// en vez de un estilo en línea, que el design system no permite (igual que ProgressTrack).
// Sirve en Server y en Client Components.

export interface BarSegment {
  value: number
  /** Color del tramo: `fill-<token>`. */
  fillClassName: string
}

interface SegmentedBarProps {
  segments: BarSegment[]
  /** Lo que lee un lector de pantalla: "7 activos, 2 por primera visita, 1 inactivo". */
  label: string
  /** Color del fondo de la tarjeta, para el corte fino entre tramos: `fill-<token>`. */
  separatorClassName?: string
  className?: string
}

export default function SegmentedBar({
  segments,
  label,
  separatorClassName = "fill-surface-container-lowest",
  className = "",
}: SegmentedBarProps) {
  const visible = segments.filter((s) => s.value > 0)
  const total = visible.reduce((sum, s) => sum + s.value, 0)
  const bars = visible.map((s, i) => {
    const before = visible.slice(0, i).reduce((sum, v) => sum + v.value, 0)
    return { ...s, x: (before / total) * 100, width: (s.value / total) * 100 }
  })

  return (
    <div role="img" aria-label={label} className={`h-2 w-full overflow-hidden rounded-full bg-track ${className}`}>
      <svg className="block h-full w-full" aria-hidden="true" focusable="false">
        {bars.map((bar, i) => (
          <rect key={i} x={`${bar.x}%`} width={`${bar.width}%`} height="100%" className={bar.fillClassName} />
        ))}
        {bars.slice(1).map((bar, i) => (
          <rect
            key={`cut-${i}`}
            x={`${bar.x}%`}
            width="3"
            height="100%"
            transform="translate(-1.5 0)"
            className={separatorClassName}
          />
        ))}
      </svg>
    </div>
  )
}
