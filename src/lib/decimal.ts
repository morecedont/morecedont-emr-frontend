// Números con decimales escritos como en Venezuela: "20,5 mm", "10,25".
// Pura, para usarla en el navegador, en las actions y en `npm run test:unit`.
//
// El campo es `type="text"` con `inputMode="decimal"` (un `type="number"` muestra
// el punto del navegador). Mientras se escribe se pasa por `sanitizeDecimalInput`;
// al guardar, `parseDecimal` lo vuelve un número con punto, que es lo que va a
// la base (`Decimal`).

/**
 * Lo que queda en el campo mientras se escribe: solo dígitos y una coma.
 * - Un punto se cambia por coma ("20.5" → "20,5").
 * - Si ya hay una coma, los puntos son separadores de miles y se quitan
 *   (al pegar "1.000,50" queda "1000,50").
 * - Cualquier otro carácter se descarta, incluido el signo menos.
 * - Solo se conserva la primera coma.
 */
export function sanitizeDecimalInput(raw: string | null | undefined): string {
  let v = (raw ?? "").replace(/\s/g, "")
  v = v.includes(",") ? v.replace(/\./g, "") : v.replace(/\./g, ",")
  v = v.replace(/[^\d,]/g, "")
  const i = v.indexOf(",")
  if (i === -1) return v
  return v.slice(0, i + 1) + v.slice(i + 1).replace(/,/g, "")
}

/**
 * De lo escrito al número que se guarda: "20,5" → 20.5.
 * Devuelve null si está vacío o no es un número (por ejemplo, solo una coma).
 * Una coma al final ("20,") vale 20: la persona todavía está escribiendo.
 */
export function parseDecimal(raw: string | null | undefined): number | null {
  const v = sanitizeDecimalInput(raw)
  if (!/\d/.test(v)) return null
  const n = Number(v.replace(",", "."))
  return Number.isFinite(n) ? n : null
}

/**
 * Del número guardado a lo que se muestra: 20.5 → "20,5".
 * Con `fixed` fija los decimales (montos: `fixed: 2` → "10,50").
 * Acepta también el texto con punto que llega de un Decimal ("20.50").
 * Vacío o inválido devuelve "".
 */
export function formatDecimal(
  value: number | string | null | undefined,
  options: { fixed?: number } = {}
): string {
  if (value === null || value === undefined || value === "") return ""
  const n = typeof value === "number" ? value : Number(value)
  if (!Number.isFinite(n)) return ""
  const text = options.fixed === undefined ? String(n) : n.toFixed(options.fixed)
  return text.replace(".", ",")
}
