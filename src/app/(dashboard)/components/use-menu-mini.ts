"use client"

import { useCallback, useEffect, useSyncExternalStore } from "react"
import { MENU_COOKIE } from "./menu-cookie"

const STORAGE_KEY = "mc-mini"

// Sin elección guardada, el menú arranca angosto en pantallas de menos de 1100 px.
const AUTO_MINI_BELOW = 1100
// Desde este ancho el menú es una columna fija; por debajo es un panel que se abre.
const WIDE_FROM = 768

const listeners = new Set<() => void>()

function subscribe(onChange: () => void) {
  listeners.add(onChange)
  window.addEventListener("resize", onChange)
  window.addEventListener("storage", onChange)
  return () => {
    listeners.delete(onChange)
    window.removeEventListener("resize", onChange)
    window.removeEventListener("storage", onChange)
  }
}

const isWide = () => window.innerWidth >= WIDE_FROM

function readPreference(): boolean {
  let pref: string | null = null
  try {
    pref = localStorage.getItem(STORAGE_KEY)
  } catch {
    // Sin acceso al almacenamiento: se usa el valor por ancho.
  }
  return pref !== null ? pref === "1" : window.innerWidth < AUTO_MINI_BELOW
}

/**
 * Menú lateral: `mini` es si se ve angosto (solo íconos). Solo aplica en pantallas
 * anchas: en celular el menú es un panel y siempre se ve completo. `wide` dice si
 * estamos en pantalla ancha. La elección se recuerda entre visitas.
 * `serverMini`: cómo lo dibuja el servidor (la cookie de la última visita).
 */
export function useMenuMini(serverMini: boolean) {
  const wide = useSyncExternalStore(subscribe, isWide, () => true)
  const mini = useSyncExternalStore(subscribe, () => isWide() && readPreference(), () => serverMini)

  // En pantalla ancha, anota cómo se ve para la próxima carga.
  useEffect(() => {
    if (!wide) return
    document.cookie = `${MENU_COOKIE}=${mini ? "1" : "0"}; path=/; max-age=31536000; samesite=lax`
  }, [wide, mini])

  const toggle = useCallback(() => {
    try {
      localStorage.setItem(STORAGE_KEY, readPreference() ? "0" : "1")
    } catch {
      // Sin almacenamiento no se recuerda.
    }
    listeners.forEach((l) => l())
  }, [])

  return { mini, wide, toggle }
}
