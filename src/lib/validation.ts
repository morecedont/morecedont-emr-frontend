// Validaciones puras (sin directiva): se usan en los formularios y en las
// Server Actions, para que el cliente y el servidor apliquen la misma regla.

// Formato de correo: algo@dominio.tld, sin espacios y con un TLD de 2+ letras.
// Que el correo exista se comprueba en el servidor (MX del dominio) y con el
// código que se manda por email.
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i

// Dominios reservados para pruebas (RFC 2606/6761). Fuera de producción, los
// correos de prueba usan estos dominios: no se les manda mail ni se busca su MX.
export function isReservedTestEmail(email: string): boolean {
  return /\.(test|example|invalid|localhost)$/i.test(email.trim())
}

export function isValidEmail(value: string): boolean {
  const email = value.trim()
  return email.length <= 254 && EMAIL_RE.test(email)
}

// Teléfono en formato internacional: +, código de país y número, 8 a 15 dígitos
// en total (E.164). Se aceptan espacios, guiones y paréntesis al escribirlo.
export function normalizePhone(value: string): string | null {
  const trimmed = value.trim()
  const digits = trimmed.replace(/[\s\-().]/g, "")
  const withPlus = digits.startsWith("+") ? digits : `+${digits}`
  return /^\+[1-9]\d{7,14}$/.test(withPlus) ? withPlus : null
}

export const SPECIALTIES = [
  "Odontología General",
  "Endodoncia",
  "Ortodoncia",
  "Periodoncia",
  "Cirugía Maxilofacial",
  "Odontopediatría",
] as const

export const PHONE_TAKEN_MESSAGE = "Ese teléfono ya está registrado en otra cuenta."
