"use client"

import { useState } from "react"
import Select, { type SelectOption } from "@/components/shared/Select"
import { PHONE_COUNTRIES, joinPhone, splitPhone, DEFAULT_PHONE_COUNTRY } from "@/lib/phone-countries"

const COUNTRY_OPTIONS: SelectOption[] = PHONE_COUNTRIES.map((c) => ({
  value: c.iso,
  label: `${c.name} (+${c.dial})`,
  triggerLabel: (
    <>
      <span className="text-xs font-bold text-secondary mr-1">{c.iso}</span>+{c.dial}
    </>
  ),
}))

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

  return (
    <div className="flex items-stretch gap-2">
      <input type="hidden" name={name} value={joinPhone(iso, local)} />
      <div className="shrink-0">
        <Select
          id={`${id}-country`}
          ariaLabel="Código de país"
          options={COUNTRY_OPTIONS}
          value={iso}
          onChange={setIso}
          disabled={disabled}
          className={fieldClassName}
          panelClassName="w-64"
        />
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
