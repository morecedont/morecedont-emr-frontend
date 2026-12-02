"use client"

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react"

export type SelectOption = {
  value: string
  /** Texto de la opción en la lista (y en el botón si no hay triggerLabel). */
  label: string
  /** Versión corta para el botón cerrado, por ejemplo "VE +58". */
  triggerLabel?: ReactNode
}

type Props = {
  /** id del botón: el <label htmlFor> apunta aquí. */
  id: string
  /** Si se pasa, un input oculto con ese name lleva el valor al FormData. */
  name?: string
  options: SelectOption[]
  value?: string
  defaultValue?: string
  onChange?: (value: string) => void
  placeholder?: string
  disabled?: boolean
  required?: boolean
  invalid?: boolean
  describedBy?: string
  /** Nombre accesible cuando no hay <label> visible. */
  ariaLabel?: string
  /** Borde, fondo, padding y ancho del botón (las clases de input del formulario). */
  className: string
  /** Ancho de la lista. Por defecto, el del botón. */
  panelClassName?: string
}

// Quita tildes y mayúsculas para la búsqueda por teclado ("me" encuentra México).
const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()

/**
 * Select con el estilo de Morecedont (la lista nativa del sistema no se puede
 * pintar). Patrón combobox de solo selección de WAI-ARIA: el foco queda en el
 * botón y las flechas mueven la opción activa.
 */
export default function Select({
  id,
  name,
  options,
  value,
  defaultValue = "",
  onChange,
  placeholder = "Seleccionar",
  disabled,
  required,
  invalid,
  describedBy,
  ariaLabel,
  className,
  panelClassName = "w-full",
}: Props) {
  const [inner, setInner] = useState(defaultValue)
  const selected = value ?? inner
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [openUp, setOpenUp] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const typed = useRef({ text: "", at: 0 })
  const listId = useId()

  const selectedIndex = options.findIndex((o) => o.value === selected)
  const current = selectedIndex >= 0 ? options[selectedIndex] : undefined

  // Cierra al tocar fuera.
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("pointerdown", onDown)
    return () => document.removeEventListener("pointerdown", onDown)
  }, [open])

  // Mantiene visible la opción activa al moverse con el teclado.
  useEffect(() => {
    if (!open || active < 0) return
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${active}"]`)
      ?.scrollIntoView({ block: "nearest" })
  }, [open, active])

  function openList() {
    if (disabled) return
    // Abre hacia arriba si abajo no entra la lista (max-h-72 = 288px).
    const rect = buttonRef.current?.getBoundingClientRect()
    if (rect) {
      const below = window.innerHeight - rect.bottom
      setOpenUp(below < 300 && rect.top > below)
    }
    setActive(selectedIndex >= 0 ? selectedIndex : 0)
    setOpen(true)
  }

  function choose(index: number) {
    const option = options[index]
    if (!option) return
    if (value === undefined) setInner(option.value)
    onChange?.(option.value)
    setOpen(false)
    buttonRef.current?.focus()
  }

  // Busca por las primeras letras, como un select nativo.
  function typeAhead(key: string) {
    const now = Date.now()
    const buffer = now - typed.current.at > 700 ? key : typed.current.text + key
    typed.current = { text: buffer, at: now }
    const start = open ? active : selectedIndex
    const ordered = options.map((_, i) => (i + Math.max(start, 0) + (buffer.length === 1 ? 1 : 0)) % options.length)
    const hit = ordered.find((i) => fold(options[i].label).startsWith(fold(buffer)))
    if (hit === undefined) return
    if (open) setActive(hit)
    else choose(hit)
  }

  function onKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return
    const last = options.length - 1
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault()
        openList()
      } else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        typeAhead(e.key)
      }
      return
    }
    switch (e.key) {
      case "ArrowDown":
        e.preventDefault()
        setActive((i) => Math.min(i + 1, last))
        break
      case "ArrowUp":
        e.preventDefault()
        setActive((i) => Math.max(i - 1, 0))
        break
      case "Home":
        e.preventDefault()
        setActive(0)
        break
      case "End":
        e.preventDefault()
        setActive(last)
        break
      case "Enter":
      case " ":
        e.preventDefault()
        choose(active)
        break
      case "Escape":
        e.preventDefault()
        setOpen(false)
        break
      case "Tab":
        setOpen(false)
        break
      default:
        if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) typeAhead(e.key)
    }
  }

  return (
    <div ref={rootRef} className="relative">
      {name && <input type="hidden" name={name} value={selected} className="text-base" />}
      <button
        ref={buttonRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        aria-label={ariaLabel}
        aria-required={required}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKeyDown}
        className={`flex items-center justify-between gap-2 text-left text-base cursor-pointer disabled:cursor-not-allowed ${open ? "border-primary ring-2 ring-primary/20" : ""} ${className}`}
      >
        <span className={`truncate ${current ? "text-on-surface" : "text-outline/60"}`}>
          {current ? (current.triggerLabel ?? current.label) : placeholder}
        </span>
        <span
          aria-hidden="true"
          className={`material-symbols-outlined text-[20px]! leading-none text-secondary shrink-0 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        >
          expand_more
        </span>
      </button>

      <ul
        ref={listRef}
        id={listId}
        role="listbox"
        aria-labelledby={id}
        tabIndex={-1}
        hidden={!open}
        className={`absolute left-0 z-40 max-h-72 overflow-y-auto overscroll-contain rounded-xl bg-surface-container-lowest p-1 shadow-xl shadow-secondary/15 ring-1 ring-outline-variant/20 ${openUp ? "bottom-full mb-1" : "top-full mt-1"} ${panelClassName}`}
      >
        {options.map((option, i) => {
          const isSelected = option.value === selected
          return (
            <li
              key={option.value}
              id={`${listId}-${i}`}
              data-index={i}
              role="option"
              aria-selected={isSelected}
              onPointerEnter={() => setActive(i)}
              // pointerdown + preventDefault: el botón no pierde el foco al elegir.
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => choose(i)}
              className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 text-base transition-colors ${
                isSelected ? "font-semibold text-primary" : "text-on-surface"
              } ${i === active ? (isSelected ? "bg-primary-fixed" : "bg-surface-container-low") : isSelected ? "bg-primary-fixed/60" : ""}`}
            >
              <span>{option.label}</span>
              {isSelected && (
                <span aria-hidden="true" className="material-symbols-outlined text-[18px]! leading-none text-primary">
                  check
                </span>
              )}
            </li>
          )
        })}
      </ul>
    </div>
  )
}
