"use client"

import { useState } from "react"
import { PHONE_COUNTRIES, joinPhone, splitPhone, DEFAULT_PHONE_COUNTRY } from "@/lib/phone-countries"

type Props = {
  /** id del input del número (para el <label htmlFor>). */
  id: string
  /** name del input oculto que lleva el teléfono completo (+584121234567). */
  name: string
  defaultValue?: string
  disabled?: boolean
  invalid?: boolean
  describedBy?: string
  /** Clases de borde, fondo, padding y foco del formulario donde se usa. */
  fieldClassName: string
}

// Selector del código de país + número local. El formulario recibe en `name`
// el teléfono ya unido en formato internacional, listo para normalizePhone().
export default function PhoneInput({
  id,
  name,
  defaultValue = "",
  disabled,
  invalid,
  describedBy,
  fieldClassName,
}: Props) {
  const initial = defaultValue ? splitPhone(defaultValue) : { iso: DEFAULT_PHONE_COUNTRY, local: "" }
  const [iso, setIso] = useState(initial.iso)
  const [local, setLocal] = useState(initial.local)
  const country = PHONE_COUNTRIES.find((c) => c.iso === iso) ?? PHONE_COUNTRIES[0]

  return (
    <div className="flex gap-2">
      <input type="hidden" name={name} value={joinPhone(iso, local)} />
      {/* Caja visible con "VE +58" y el <select> nativo transparente encima: se abre
          la lista del sistema (cómoda en mobile) y el lector de pantalla lee el país. */}
      <div
        className={`relative shrink-0 flex items-center gap-1 text-base focus-within:ring-2 focus-within:ring-primary/20 focus-within:border-primary ${fieldClassName} ${disabled ? "opacity-60" : ""}`}
      >
        <span aria-hidden="true" className="text-on-surface whitespace-nowrap">
          <span className="text-xs font-bold text-secondary mr-1">{iso}</span>+{country.dial}
        </span>
        <span aria-hidden="true" className="material-symbols-outlined text-[18px]! text-secondary">
          expand_more
        </span>
        <select
          aria-label="Código de país"
          value={iso}
          onChange={(e) => setIso(e.target.value)}
          disabled={disabled}
          className="absolute inset-0 w-full h-full opacity-0 cursor-pointer text-base disabled:cursor-not-allowed"
        >
          {PHONE_COUNTRIES.map((c) => (
            <option key={c.iso} value={c.iso}>
              {c.name} (+{c.dial})
            </option>
          ))}
        </select>
      </div>
      <input className={`min-w-0 flex-1 text-base ${fieldClassName}`}
        id={id}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        placeholder="412 123 4567"
        value={local}
        onChange={(e) => setLocal(e.target.value.replace(/[^\d\s\-()]/g, ""))}
        required
        aria-required="true"
        aria-invalid={invalid}
        aria-describedby={describedBy}
        disabled={disabled}
      />
    </div>
  )
}
