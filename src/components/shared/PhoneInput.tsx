"use client"

import { useState } from "react"
import Select, { type SelectOption } from "@/components/shared/Select"
import {
  PHONE_COUNTRIES,
  FREQUENT_PHONE_COUNTRIES,
  joinPhone,
  splitPhone,
  DEFAULT_PHONE_COUNTRY,
} from "@/lib/phone-countries"

// Arriba los más usados (en su orden), después todos por orden alfabético.
const frequent = FREQUENT_PHONE_COUNTRIES.map((iso) => PHONE_COUNTRIES.find((c) => c.iso === iso)!)
const rest = PHONE_COUNTRIES.filter((c) => !FREQUENT_PHONE_COUNTRIES.includes(c.iso))

const COUNTRY_OPTIONS: SelectOption[] = [
  ...frequent.map((c) => ({ c, group: "Más usados" })),
  ...rest.map((c) => ({ c, group: "Todos los países" })),
].map(({ c, group }) => ({
  value: c.iso,
  label: `${c.name} (+${c.dial})`,
  group,
  keywords: `+${c.dial} ${c.dial} ${c.iso}`,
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
  /** Para un formulario controlado: recibe el teléfono ya unido cada vez que cambia. */
  onChange?: (value: string) => void
  /** false en un teléfono opcional (por ejemplo, el del contacto de emergencia). */
  required?: boolean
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
  onChange,
  required = true,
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
          onChange={(v) => {
            setIso(v)
            onChange?.(joinPhone(v, local))
          }}
          disabled={disabled}
          className={fieldClassName}
          searchable
          searchPlaceholder="Buscar país o código"
          panelClassName="w-72"
        />
      </div>
      <input className={`min-w-0 flex-1 text-base ${fieldClassName}`}
        id={id}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        placeholder={iso === "VE" ? "412 123 4567" : "Número de teléfono"}
        value={local}
        onChange={(e) => {
          const next = e.target.value.replace(/[^\d\s\-()]/g, "")
          setLocal(next)
          onChange?.(joinPhone(iso, next))
        }}
        required={required}
        aria-required={required}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        disabled={disabled}
      />
    </div>
  )
}
