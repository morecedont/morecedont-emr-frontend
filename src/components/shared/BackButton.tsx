// Botón "‹ Atrás" de las pantallas internas (ficha, editar, nuevo paciente, historia…).
// Va arriba a la izquierda en todos los anchos y reemplaza la ruta tipo directorio
// ("Pacientes › Daniela Pérez"). Lleva al nivel anterior, no a la página anterior del
// navegador: por eso es un link a `href` y no `history.back()`.
//
// `to` es el nombre del nivel al que vuelve: lo lee el lector de pantalla
// ("Volver a Daniela Pérez Rangel") y sale al dejar el mouse encima.

import Link from "next/link"

type Props = {
  href: string
  /** Nombre del nivel anterior: "Pacientes", "Daniela Pérez Rangel"… */
  to: string
}

export default function BackButton({ href, to }: Props) {
  const label = `Volver a ${to}`
  return (
    <Link
      href={href}
      aria-label={label}
      title={label}
      className="group inline-flex h-11 items-center gap-1 rounded-lg border border-outline-variant/40 bg-surface-container-lowest pl-2 pr-4 text-sm font-semibold text-on-surface-variant transition-colors hover:border-primary/30 hover:bg-primary-fixed/50 hover:text-primary"
    >
      <span
        aria-hidden="true"
        className="material-symbols-outlined text-[20px]! leading-none motion-safe:transition-transform motion-safe:group-hover:-translate-x-0.5"
      >
        chevron_left
      </span>
      Atrás
    </Link>
  )
}
