"use client"

// Modal base de Morecedont. Todas las pantallas lo usan, así que todos se portan igual:
// - Se cierra con Escape, con la X y tocando afuera (y con el "Cancelar" que pongas en `footer`).
// - Al abrir, el foco entra al modal; al cerrar, vuelve al botón que lo abrió.
// - Tab no se sale del modal.
// - La página de atrás no se mueve (bloquea el scroll y reserva el ancho de la barra).
// - Si el contenido no entra en la pantalla, el scroll es solo dentro del modal.
// - En el teléfono se abre como hoja desde abajo; desde `sm:`, centrado.
//
// Con `dismissible={false}` (por ejemplo, mientras se guarda) no se cierra de ninguna forma.

import { useEffect, useId, useRef, useSyncExternalStore, type ReactNode } from "react"
import { createPortal } from "react-dom"

type Size = "sm" | "md" | "lg"

const SIZE_CLASS: Record<Size, string> = {
  sm: "sm:max-w-md",
  md: "sm:max-w-xl",
  lg: "sm:max-w-4xl",
}

const FOCUSABLE =
  'a[href], button:not(:disabled), input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])'

const subscribeNothing = () => () => {}

// Cuántos modales hay abiertos: la página solo se desbloquea al cerrar el último.
let openCount = 0
let savedOverflow = ""
let savedPaddingRight = ""

function lockPage() {
  if (openCount++ > 0) return
  const body = document.body
  savedOverflow = body.style.overflow
  savedPaddingRight = body.style.paddingRight
  const scrollbar = window.innerWidth - document.documentElement.clientWidth
  body.style.overflow = "hidden"
  if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`
}

function unlockPage() {
  if (--openCount > 0) return
  document.body.style.overflow = savedOverflow
  document.body.style.paddingRight = savedPaddingRight
}

type Props = {
  open: boolean
  onClose: () => void
  title: string
  /** Línea pequeña encima del título (por ejemplo "Cita" con su estado). */
  kicker?: ReactNode
  /** Texto corto debajo del título. */
  description?: string
  children: ReactNode
  /** Botones de abajo (Cancelar y la acción). Quedan fijos mientras el contenido hace scroll. */
  footer?: ReactNode
  size?: Size
  /** false: ni Escape, ni la X, ni tocar afuera cierran el modal. */
  dismissible?: boolean
  /**
   * "side": en pantallas medianas se abre como panel pegado a la derecha (en el teléfono sigue
   * siendo una hoja desde abajo). Para resúmenes que acompañan una lista.
   */
  placement?: "center" | "side"
  /**
   * Sin cabecera ni pie: el contenido trae lo suyo (incluido el botón de cerrar, que llama a
   * `onClose`). `title` queda como nombre accesible, oculto a la vista.
   */
  bare?: boolean
  /** A qué campo va el foco al abrir. Por defecto, el primero del contenido. */
  initialFocusRef?: React.RefObject<HTMLElement | null>
}

export default function Modal({
  open,
  onClose,
  title,
  kicker,
  description,
  children,
  footer,
  size = "md",
  dismissible = true,
  placement = "center",
  bare = false,
  initialFocusRef,
}: Props) {
  const titleId = useId()
  const descriptionId = useId()
  const panelRef = useRef<HTMLDivElement>(null)
  const pressedOutside = useRef(false)
  const onCloseRef = useRef(onClose)
  const dismissibleRef = useRef(dismissible)
  // El portal necesita el documento: en el servidor no hay, en el navegador sí.
  const mounted = useSyncExternalStore(subscribeNothing, () => true, () => false)

  useEffect(() => {
    onCloseRef.current = onClose
    dismissibleRef.current = dismissible
  })

  // Bloqueo de la página, foco de entrada y foco de regreso.
  useEffect(() => {
    if (!open) return
    const opener = document.activeElement as HTMLElement | null
    lockPage()
    const panel = panelRef.current
    const body = panel?.querySelector<HTMLElement>("[data-modal-body]")
    const target = initialFocusRef?.current ?? body?.querySelector<HTMLElement>(FOCUSABLE) ?? panel
    target?.focus({ preventScroll: true })
    return () => {
      unlockPage()
      if (opener && document.contains(opener)) opener.focus({ preventScroll: true })
    }
  }, [open, initialFocusRef])

  if (!open || !mounted) return null

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      // Una lista o un calendario abierto dentro del modal cierran solo lo suyo.
      if (e.defaultPrevented) return
      e.stopPropagation()
      if (dismissibleRef.current) onCloseRef.current()
      return
    }
    if (e.key !== "Tab") return
    const items = Array.from(panelRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []).filter((el) => el.offsetParent !== null)
    if (items.length === 0) {
      e.preventDefault()
      return
    }
    const firstItem = items[0]
    const lastItem = items[items.length - 1]
    const active = document.activeElement
    if (e.shiftKey && (active === firstItem || active === panelRef.current)) {
      e.preventDefault()
      lastItem.focus()
    } else if (!e.shiftKey && active === lastItem) {
      e.preventDefault()
      firstItem.focus()
    }
  }

  return createPortal(
    <div
      className={`fixed inset-0 z-50 flex items-end justify-center bg-on-surface/40 p-0 ${
        placement === "side" ? "sm:items-stretch sm:justify-end sm:p-3" : "sm:items-center sm:p-4"
      }`}
      // Cierra solo si el clic empezó y terminó en el fondo (arrastrar para seleccionar texto no cierra).
      onMouseDown={(e) => {
        pressedOutside.current = e.target === e.currentTarget
      }}
      onMouseUp={(e) => {
        if (pressedOutside.current && e.target === e.currentTarget && dismissible) onClose()
        pressedOutside.current = false
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        className={`flex max-h-[90dvh] w-full flex-col overflow-hidden rounded-t-xl bg-surface-container-lowest shadow-xl shadow-secondary/15 focus:outline-none ${
          placement === "side" ? "sm:max-h-none sm:max-w-md sm:rounded-3xl" : `sm:rounded-xl ${SIZE_CLASS[size]}`
        }`}
      >
        {bare && (
          <>
            <h2 id={titleId} className="sr-only">
              {title}
            </h2>
            <div data-modal-body className="flex-1 overflow-y-auto overscroll-contain p-5">
              {children}
            </div>
          </>
        )}
        {!bare && (<>
        <div className="flex items-start justify-between gap-3 px-6 pt-6">
          <div className="min-w-0">
            {kicker && <div className="mb-1 flex items-center gap-2 text-sm font-semibold text-primary">{kicker}</div>}
            <h2 id={titleId} className="font-headline text-lg font-semibold text-on-surface">
              {title}
            </h2>
            {description && (
              <p id={descriptionId} className="mt-1 text-sm text-secondary">
                {description}
              </p>
            )}
          </div>
          {dismissible && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar"
              className="-mr-2 -mt-1 grid h-11 w-11 shrink-0 place-items-center rounded-lg text-outline transition-colors hover:bg-surface-container-low hover:text-primary"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[22px]! leading-none">
                close
              </span>
            </button>
          )}
        </div>

        <div data-modal-body className="flex-1 overflow-y-auto overscroll-contain px-6 py-4">
          {children}
        </div>

        {footer && <div className="flex flex-col-reverse gap-3 px-6 pb-6 pt-2 sm:flex-row sm:justify-end">{footer}</div>}
        </>)}
      </div>
    </div>,
    document.body
  )
}
