"use client"

import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react"
import { shouldOpenUp } from "@/lib/panel-placement"

export type SelectOption = {
  value: string
  /** Texto de la opción en la lista (y en el botón si no hay triggerLabel). */
  label: string
  /** Versión corta para el botón cerrado, por ejemplo "VE +58". */
  triggerLabel?: ReactNode
  /** Título del grupo. Se muestra al cambiar de grupo, salvo mientras se busca. */
  group?: string
  /** Texto extra que también encuentra la opción al buscar, por ejemplo "+58". */
  keywords?: string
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
  /** Agrega un buscador arriba de la lista (para listas largas). */
  searchable?: boolean
  searchPlaceholder?: string
  /** Borde, fondo, padding y ancho del botón (las clases de input del formulario). */
  className: string
  /** Ancho de la lista. Por defecto, el del botón. */
  panelClassName?: string
  /** Botón y opciones en texto chico (14 px), para filtros. Los formularios quedan en 16 px; el buscador siempre en 16 px (iOS hace zoom con menos). */
  compact?: boolean
}

// Quita tildes y mayúsculas para buscar ("me" encuentra México).
const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()

// Primero las que empiezan con lo buscado (o alguna de sus palabras), después el resto.
function search(options: SelectOption[], query: string): SelectOption[] {
  const q = fold(query.trim())
  if (!q) return options
  const starts: SelectOption[] = []
  const contains: SelectOption[] = []
  for (const o of options) {
    const label = fold(o.label)
    const extra = fold(o.keywords ?? "")
    if (label.startsWith(q) || label.split(/[\s(]+/).some((w) => w.startsWith(q))) starts.push(o)
    else if (label.includes(q) || extra.split(/\s+/).some((w) => w.startsWith(q))) contains.push(o)
  }
  return [...starts, ...contains]
}

/**
 * Select con el estilo de Morecedont (la lista nativa del sistema no se puede
 * pintar). Patrón combobox de WAI-ARIA: el foco queda en el botón (o en el
 * buscador, si hay) y las flechas mueven la opción activa.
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
  searchable,
  searchPlaceholder = "Buscar",
  className,
  panelClassName = "w-full",
  compact = false,
}: Props) {
  const [inner, setInner] = useState(defaultValue)
  const selected = value ?? inner
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [openUp, setOpenUp] = useState(false)
  const [query, setQuery] = useState("")
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const searchRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const typed = useRef({ text: "", at: 0 })
  const listId = useId()

  const visible = searchable ? search(options, query) : options
  const current = options.find((o) => o.value === selected)

  // Cierra al tocar fuera.
  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      if (!rootRef.current?.contains(e.target as Node)) {
        setOpen(false)
        setQuery("")
      }
    }
    document.addEventListener("pointerdown", onDown)
    return () => document.removeEventListener("pointerdown", onDown)
  }, [open])

  // Al abrir, el foco queda dentro del Select: en el buscador si hay, y si no en el
  // botón. Safari y Firefox en Mac no dan foco al botón con el clic, y sin foco aquí
  // las flechas y Escape irían a otro lado (Escape cerraría el modal que lo contiene).
  useEffect(() => {
    if (!open) return
    if (searchable) searchRef.current?.focus()
    else buttonRef.current?.focus({ preventScroll: true })
  }, [open, searchable])

  // Mantiene visible la opción activa al moverse con el teclado.
  useEffect(() => {
    if (!open || active < 0) return
    listRef.current
      ?.querySelector<HTMLElement>(`[data-index="${active}"]`)
      ?.scrollIntoView({ block: "nearest" })
  }, [open, active])

  function openList() {
    if (disabled) return
    // Abre hacia arriba si abajo no entra la lista.
    if (buttonRef.current) setOpenUp(shouldOpenUp(buttonRef.current, searchable ? 360 : 300))
    const index = options.findIndex((o) => o.value === selected)
    setQuery("")
    setActive(index >= 0 ? index : 0)
    setOpen(true)
  }

  function close(refocus: boolean) {
    setOpen(false)
    setQuery("")
    if (refocus) buttonRef.current?.focus()
  }

  function choose(option: SelectOption | undefined) {
    if (!option) return
    if (value === undefined) setInner(option.value)
    onChange?.(option.value)
    close(true)
  }

  // Sin buscador: salta por las primeras letras, como un select nativo.
  function typeAhead(key: string) {
    const now = Date.now()
    const buffer = now - typed.current.at > 700 ? key : typed.current.text + key
    typed.current = { text: buffer, at: now }
    const start = open ? active : options.findIndex((o) => o.value === selected)
    const step = buffer.length === 1 ? 1 : 0
    const ordered = options.map((_, i) => (i + Math.max(start, 0) + step) % options.length)
    const hit = ordered.find((i) => fold(options[i].label).startsWith(fold(buffer)))
    if (hit === undefined) return
    if (open) setActive(hit)
    else choose(options[hit])
  }

  // Teclas comunes al botón y al buscador mientras la lista está abierta.
  function navigate(e: KeyboardEvent<HTMLElement>): boolean {
    const last = visible.length - 1
    switch (e.key) {
      case "ArrowDown":
        setActive((i) => Math.min(i + 1, last))
        break
      case "ArrowUp":
        setActive((i) => Math.max(i - 1, 0))
        break
      case "Enter":
        choose(visible[active])
        break
      case "Escape":
        // Cierra solo la lista: si está dentro de un modal, el modal sigue abierto.
        e.stopPropagation()
        close(true)
        break
      case "Tab":
        close(false)
        return true
      default:
        return false
    }
    e.preventDefault()
    return true
  }

  function onButtonKeyDown(e: KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return
    const printable = e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey
    if (!open) {
      if (["ArrowDown", "ArrowUp", "Enter", " "].includes(e.key)) {
        e.preventDefault()
        openList()
      } else if (printable) {
        typeAhead(e.key)
      }
      return
    }
    if (navigate(e)) return
    if (e.key === " ") {
      e.preventDefault()
      choose(visible[active])
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault()
      setActive(e.key === "Home" ? 0 : visible.length - 1)
    } else if (printable) {
      typeAhead(e.key)
    }
  }

  const activeId = open && active >= 0 && visible[active] ? `${listId}-${active}` : undefined

  return (
    <div ref={rootRef} className="relative">
      {name && <input type="hidden" name={name} value={selected} className="text-base" />}
      <button
        ref={buttonRef}
        id={id}
        type="button"
        role="combobox"
        data-field
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-activedescendant={searchable ? undefined : activeId}
        aria-label={ariaLabel}
        aria-required={required}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        disabled={disabled}
        onClick={() => (open ? close(false) : openList())}
        onKeyDown={onButtonKeyDown}
        className={`flex items-center justify-between gap-2 text-left ${compact ? "text-sm" : "text-base"} cursor-pointer disabled:cursor-not-allowed ${open ? "border-primary ring-2 ring-primary/20" : ""} ${className}`}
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

      <div
        hidden={!open}
        className={`absolute left-0 z-40 rounded-xl bg-surface-container-lowest p-1 shadow-xl shadow-secondary/15 ring-1 ring-outline-variant/20 ${openUp ? "bottom-full mb-1" : "top-full mt-1"} ${panelClassName}`}
      >
        {searchable && (
          <div className="relative p-1 pb-2">
            <span
              aria-hidden="true"
              className="material-symbols-outlined pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[18px]! leading-none text-outline"
            >
              search
            </span>
            <input className="w-full h-11 text-base rounded-lg bg-surface-container-low pl-10 pr-3 text-on-surface placeholder:text-outline/60 outline-none focus:ring-2 focus:ring-primary/20"
              ref={searchRef}
              type="text"
              role="combobox"
              aria-label={searchPlaceholder}
              aria-autocomplete="list"
              aria-expanded={open}
              aria-controls={listId}
              aria-activedescendant={activeId}
              autoComplete="off"
              spellCheck={false}
              placeholder={searchPlaceholder}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setActive(0)
              }}
              onKeyDown={(e) => {
                navigate(e)
              }}
            />
          </div>
        )}
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-labelledby={id}
          tabIndex={-1}
          className={`max-h-64 overflow-y-auto overscroll-contain ${compact ? "space-y-0.5" : ""}`}
        >
          {visible.length === 0 && (
            <li role="presentation" className="px-3 py-3 text-sm text-outline">
              Sin resultados
            </li>
          )}
          {visible.map((option, i) => {
            const isSelected = option.value === selected
            const showGroup = !query && option.group && option.group !== visible[i - 1]?.group
            return (
              <li key={option.value} role="presentation">
                {showGroup && (
                  <p className="px-3 pt-3 pb-1 text-xs font-bold uppercase tracking-wider text-secondary">
                    {option.group}
                  </p>
                )}
                <div
                  id={`${listId}-${i}`}
                  data-index={i}
                  role="option"
                  aria-selected={isSelected}
                  onPointerEnter={() => setActive(i)}
                  // pointerdown + preventDefault: el foco no se mueve al elegir.
                  onPointerDown={(e) => e.preventDefault()}
                  onClick={() => choose(option)}
                  className={`flex min-h-11 cursor-pointer items-center justify-between gap-3 rounded-lg px-3 py-2 ${compact ? "text-sm" : "text-base"} transition-colors ${
                    isSelected ? "font-semibold text-primary" : "text-on-surface"
                  } ${i === active ? (isSelected ? "bg-primary-fixed" : "bg-surface-container-low") : isSelected ? "bg-primary-fixed/60" : ""}`}
                >
                  <span>{option.label}</span>
                  {isSelected && (
                    <span aria-hidden="true" className="material-symbols-outlined text-[18px]! leading-none text-primary">
                      check
                    </span>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}
