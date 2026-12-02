// Códigos de país para el selector de teléfono. Puro (sin directiva): lo usan
// el componente PhoneInput y cualquier validación.

export type PhoneCountry = { iso: string; name: string; dial: string }

// Venezuela primero (mercado principal); el resto por orden alfabético.
export const PHONE_COUNTRIES: PhoneCountry[] = [
  { iso: "VE", name: "Venezuela", dial: "58" },
  { iso: "AR", name: "Argentina", dial: "54" },
  { iso: "BO", name: "Bolivia", dial: "591" },
  { iso: "BR", name: "Brasil", dial: "55" },
  { iso: "CL", name: "Chile", dial: "56" },
  { iso: "CO", name: "Colombia", dial: "57" },
  { iso: "CR", name: "Costa Rica", dial: "506" },
  { iso: "CU", name: "Cuba", dial: "53" },
  { iso: "EC", name: "Ecuador", dial: "593" },
  { iso: "SV", name: "El Salvador", dial: "503" },
  { iso: "ES", name: "España", dial: "34" },
  { iso: "US", name: "Estados Unidos", dial: "1" },
  { iso: "GT", name: "Guatemala", dial: "502" },
  { iso: "HN", name: "Honduras", dial: "504" },
  { iso: "MX", name: "México", dial: "52" },
  { iso: "NI", name: "Nicaragua", dial: "505" },
  { iso: "PA", name: "Panamá", dial: "507" },
  { iso: "PY", name: "Paraguay", dial: "595" },
  { iso: "PE", name: "Perú", dial: "51" },
  { iso: "PT", name: "Portugal", dial: "351" },
  { iso: "PR", name: "Puerto Rico", dial: "1" },
  { iso: "DO", name: "República Dominicana", dial: "1" },
  { iso: "UY", name: "Uruguay", dial: "598" },
]

export const DEFAULT_PHONE_COUNTRY = "VE"

// Códigos de área del +1 que no son de Estados Unidos.
const NANP_AREAS: Record<string, string> = {
  "787": "PR",
  "939": "PR",
  "809": "DO",
  "829": "DO",
  "849": "DO",
}

/** Separa un teléfono guardado (+584121234567) en país y número local. */
export function splitPhone(e164: string): { iso: string; local: string } {
  const digits = e164.replace(/\D/g, "")
  if (!e164.trim().startsWith("+") || !digits) {
    // Dato viejo sin código de país: se muestra tal cual con el país por defecto.
    return { iso: DEFAULT_PHONE_COUNTRY, local: e164.trim() }
  }
  if (digits.startsWith("1")) {
    const iso = NANP_AREAS[digits.slice(1, 4)] ?? "US"
    return { iso, local: digits.slice(1) }
  }
  // El código más largo que coincida (591 antes que 59…).
  const match = [...PHONE_COUNTRIES]
    .sort((a, b) => b.dial.length - a.dial.length)
    .find((c) => digits.startsWith(c.dial))
  return match
    ? { iso: match.iso, local: digits.slice(match.dial.length) }
    : { iso: DEFAULT_PHONE_COUNTRY, local: e164.trim() }
}

/**
 * Une país y número local en formato internacional (+584121234567). Quita
 * espacios, guiones y el 0 inicial que se usa al marcar dentro del país
 * (0412 → 412). Devuelve "" si no hay número.
 */
export function joinPhone(iso: string, local: string): string {
  const country = PHONE_COUNTRIES.find((c) => c.iso === iso)
  const digits = local.replace(/\D/g, "").replace(/^0+/, "")
  if (!country || !digits) return ""
  return `+${country.dial}${digits}`
}
