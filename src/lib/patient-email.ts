// Correo del paciente: obligatorio, salvo que el doctor marque "No tiene correo"
// (niños, adultos mayores). Pura, para usarla en el navegador, en las actions y
// en `npm run test:unit`.

export const PATIENT_EMAIL_MAX = 254
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export const PATIENT_EMAIL_ERRORS = {
  missing: "Escribe el correo del paciente o marca que no tiene.",
  invalid: "Escribe un correo válido.",
} as const

export function isValidEmail(value: string): boolean {
  const v = value.trim()
  return v.length <= PATIENT_EMAIL_MAX && EMAIL_RE.test(v)
}

/**
 * Lo que se guarda en `patients.email`: el correo limpio, o null si no tiene.
 * Devuelve un error si falta o no es válido.
 */
export function resolvePatientEmail(
  email: string | null | undefined,
  noEmail: boolean
): { email: string | null } | { error: string } {
  if (noEmail) return { email: null }
  const v = (email ?? "").trim()
  if (!v) return { error: PATIENT_EMAIL_ERRORS.missing }
  if (!isValidEmail(v)) return { error: PATIENT_EMAIL_ERRORS.invalid }
  return { email: v }
}
