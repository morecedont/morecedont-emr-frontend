"use client"

// Aviso (toast) de una línea después de cada acción: qué pasó y a quién.
// "Cita guardada: Vie 18 dic, 7:30 AM. Le enviamos el aviso a María y a ti."
//
// Uso: envolver la pantalla con <ToastProvider> (ya está en el dashboard) y, en
// un componente de cliente, `const toast = useToast()` y `toast.success("…")` o
// `toast.error("…")`. Hay un solo aviso a la vez: el nuevo reemplaza al anterior.

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react"

type ToastKind = "success" | "error"
type ToastState = { id: number; message: string; kind: ToastKind }

type ToastApi = {
  success: (message: string) => void
  error: (message: string) => void
}

const ToastContext = createContext<ToastApi | null>(null)

/** Cuánto dura a la vista. El error dura más: hay que alcanzar a leer qué hacer. */
const DURATION_MS: Record<ToastKind, number> = { success: 3500, error: 6000 }

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null)
  const nextId = useRef(0)

  const show = useCallback((kind: ToastKind, message: string) => {
    setToast({ id: ++nextId.current, message, kind })
  }, [])

  const api = useMemo<ToastApi>(
    () => ({ success: (m) => show("success", m), error: (m) => show("error", m) }),
    [show]
  )

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), DURATION_MS[toast.kind])
    return () => clearTimeout(timer)
  }, [toast])

  return (
    <ToastContext.Provider value={api}>
      {children}
      {/* Las dos regiones existen siempre, para que el lector de pantalla anuncie el cambio de texto. */}
      <div className="pointer-events-none fixed inset-x-0 bottom-6 z-60 flex justify-center px-4">
        <div role="status" aria-live="polite" className="max-w-full">
          {toast?.kind === "success" && <ToastBubble key={toast.id} toast={toast} onClose={() => setToast(null)} />}
        </div>
        <div role="alert" className="max-w-full">
          {toast?.kind === "error" && <ToastBubble key={toast.id} toast={toast} onClose={() => setToast(null)} />}
        </div>
      </div>
    </ToastContext.Provider>
  )
}

function ToastBubble({ toast, onClose }: { toast: ToastState; onClose: () => void }) {
  const isError = toast.kind === "error"
  return (
    <div className="pointer-events-auto flex max-w-full items-center gap-3 rounded-xl bg-sidebar py-3 pl-4 pr-2 text-sm text-on-primary shadow-xl shadow-secondary/30 motion-safe:animate-toast-in">
      <span
        aria-hidden="true"
        className={`material-symbols-filled text-[20px]! leading-none ${isError ? "text-error-container" : "text-success-accent"}`}
      >
        {isError ? "error" : "check_circle"}
      </span>
      <p className="min-w-0 flex-1">{toast.message}</p>
      <button
        type="button"
        onClick={onClose}
        aria-label="Cerrar aviso"
        className="grid h-11 w-11 shrink-0 place-items-center rounded-lg text-on-primary/70 transition-colors hover:bg-on-primary/10 hover:text-on-primary"
      >
        <span aria-hidden="true" className="material-symbols-outlined text-[18px]! leading-none">
          close
        </span>
      </button>
    </div>
  )
}

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error("useToast tiene que usarse dentro de <ToastProvider>.")
  return ctx
}
