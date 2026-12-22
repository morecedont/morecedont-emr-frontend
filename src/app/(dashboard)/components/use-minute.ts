"use client"

import { useSyncExternalStore } from "react"

const MINUTE_MS = 60_000

function subscribe(onChange: () => void) {
  // Se avisa justo al cambiar el minuto, no a un intervalo cualquiera: así el reloj no se atrasa.
  let timer: ReturnType<typeof setTimeout>
  const schedule = () => {
    timer = setTimeout(() => {
      onChange()
      schedule()
    }, MINUTE_MS - (Date.now() % MINUTE_MS) + 50)
  }
  schedule()
  // Al volver a la pestaña la hora puede haber pasado de largo.
  document.addEventListener("visibilitychange", onChange)
  return () => {
    clearTimeout(timer)
    document.removeEventListener("visibilitychange", onChange)
  }
}

/**
 * La hora actual (ms), que cambia una vez por minuto. En el servidor y al hidratar usa
 * `serverNow` (el instante en que el servidor armó la página), así el HTML coincide.
 */
export function useMinute(serverNow: number): number {
  return useSyncExternalStore(
    subscribe,
    () => Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS,
    () => Math.floor(serverNow / MINUTE_MS) * MINUTE_MS,
  )
}
