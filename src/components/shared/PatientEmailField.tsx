"use client"

// Correo del paciente, obligatorio, con la casilla "No tiene correo" (niños,
// adultos mayores). La regla vive en src/lib/patient-email.ts y la vuelven a
// aplicar las actions en el servidor.

interface PatientEmailFieldProps {
  id: string
  email: string
  noEmail: boolean
  onEmailChange: (value: string) => void
  onNoEmailChange: (value: boolean) => void
  error?: string | null
  label?: React.ReactNode
  labelClassName: string
  /** md: px-3 py-2.5 (receta del design system); lg: px-4 py-3 (formularios de paciente). */
  size?: "md" | "lg"
  placeholder?: string
  /** La casilla va debajo del campo (formulario del paciente) en vez de junto a la etiqueta. */
  checkboxBelow?: boolean
}

export default function PatientEmailField({
  id,
  email,
  noEmail,
  onEmailChange,
  onNoEmailChange,
  error,
  label = "Correo electrónico",
  labelClassName,
  size = "md",
  placeholder = "correo@ejemplo.com",
  checkboxBelow = false,
}: PatientEmailFieldProps) {
  const errorId = `${id}-error`
  const pad = size === "lg" ? "px-4 py-3" : "px-3 py-2.5"
  const tone = error
    ? "border-error/50 text-error focus:ring-error/20 focus:border-error"
    : "border-outline-variant/40 text-on-surface focus:ring-primary/20 focus:border-primary"

  const checkbox = (
    <label className="inline-flex min-h-11 cursor-pointer items-center gap-2 text-sm text-secondary">
      <input
        type="checkbox"
        checked={noEmail}
        onChange={(e) => onNoEmailChange(e.target.checked)}
        className="h-5 w-5 cursor-pointer accent-primary"
      />
      No tiene correo
    </label>
  )

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <label htmlFor={id} className={labelClassName}>
          {label}
          {!noEmail && <span className="text-error"> *</span>}
        </label>
        {!checkboxBelow && checkbox}
      </div>
      <input
        id={id}
        type="email"
        inputMode="email"
        autoComplete="off"
        value={noEmail ? "" : email}
        disabled={noEmail}
        required={!noEmail}
        aria-required={!noEmail}
        aria-invalid={!!error}
        aria-describedby={error ? errorId : undefined}
        onChange={(e) => onEmailChange(e.target.value)}
        placeholder={noEmail ? "Sin correo: la cita no le llegará al paciente" : placeholder}
        className={`w-full text-base bg-surface-container-lowest border rounded-lg ${pad} ${tone} placeholder:text-outline/60 focus:outline-none focus:ring-2 transition-all disabled:cursor-not-allowed disabled:bg-surface-container-low`}
      />
      {checkboxBelow && checkbox}
      {error && (
        <p id={errorId} className={`${size === "lg" ? "text-sm" : "text-xs"} text-error mt-1`}>
          {error}
        </p>
      )}
    </div>
  )
}
