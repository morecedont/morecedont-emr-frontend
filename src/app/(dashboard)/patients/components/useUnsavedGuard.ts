"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"

// "¿Salir sin guardar?": con cambios, cualquier link de la app (Atrás, Cancelar, el
// menú) pregunta antes, y cerrar o recargar la pestaña muestra el aviso del navegador.
// El escucha va en `window` en fase de captura para adelantarse a next/link.
export function useUnsavedGuard(dirty: boolean) {
  const router = useRouter()
  const [pendingHref, setPendingHref] = useState<string | null>(null)

  useEffect(() => {
    if (!dirty) return

    function onClick(e: MouseEvent) {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const link = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null
      if (!link || link.target === "_blank" || link.hasAttribute("download")) return
      const url = new URL(link.href, window.location.href)
      // Otro sitio: lo cubre beforeunload. La misma página (un ancla): no se sale.
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return
      e.preventDefault()
      e.stopPropagation()
      setPendingHref(url.pathname + url.search)
    }

    function onBeforeUnload(e: BeforeUnloadEvent) {
      e.preventDefault()
      e.returnValue = ""
    }

    window.addEventListener("click", onClick, true)
    window.addEventListener("beforeunload", onBeforeUnload)
    return () => {
      window.removeEventListener("click", onClick, true)
      window.removeEventListener("beforeunload", onBeforeUnload)
    }
  }, [dirty])

  return {
    asking: pendingHref !== null,
    stay: () => setPendingHref(null),
    leave: () => {
      if (pendingHref) router.push(pendingHref)
      setPendingHref(null)
    },
  }
}
