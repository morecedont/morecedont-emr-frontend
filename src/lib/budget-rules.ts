// Reglas del presupuesto en PDF (plan de tratamiento de una historia).
// Puro y sin imports: se usa en el navegador al armar el PDF y en
// `npm run test:unit` (scripts/unit/budget-rules.test.ts).

/** Días que vale el presupuesto desde que se emite. */
export const BUDGET_VALIDITY_DAYS = 30

export type BudgetCurrency = "USD" | "VES" | "EUR"

export interface BudgetItemInput {
  item_number: number
  description: string
  /** Monto con punto decimal, como llega de un Decimal ("1234.5"). */
  cost: string
}

const CURRENCY_PREFIX: Record<BudgetCurrency, string> = {
  USD: "$",
  VES: "Bs.",
  EUR: "€",
}

const MONTHS = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre",
]

/** Monto en centavos enteros, para sumar sin errores de coma flotante. Inválido → 0. */
function toCents(value: number | string): number {
  const n = typeof value === "number" ? value : Number(value)
  return Number.isFinite(n) ? Math.round(n * 100) : 0
}

/** Monto como en Venezuela: 1234.5 → "1.234,50". */
export function formatMoney(value: number | string): string {
  const cents = toCents(value)
  const sign = cents < 0 ? "-" : ""
  const abs = Math.abs(cents)
  const int = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")
  const dec = (abs % 100).toString().padStart(2, "0")
  return `${sign}${int},${dec}`
}

/** Monto con la moneda de la historia: "$ 1.234,50", "Bs. 80,00", "€ 10,00". */
export function formatMoneyWithCurrency(value: number | string, currency: string): string {
  const prefix = CURRENCY_PREFIX[currency as BudgetCurrency] ?? currency
  return `${prefix} ${formatMoney(value)}`
}

/** Ítems ordenados por número, sin los que no tienen descripción. */
export function budgetRows(items: BudgetItemInput[]): BudgetItemInput[] {
  return items
    .filter((i) => i.description.trim() !== "")
    .slice()
    .sort((a, b) => a.item_number - b.item_number)
}

/** Total del presupuesto, con punto decimal ("1234.50"). */
export function budgetTotal(items: BudgetItemInput[]): string {
  const cents = budgetRows(items).reduce((acc, i) => acc + toCents(i.cost), 0)
  return (cents / 100).toFixed(2)
}

/** "yyyy-MM-dd" más `days` días (calendario, sin zona horaria). */
export function addDaysToDate(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number)
  const t = new Date(Date.UTC(y, m - 1, d + days))
  return t.toISOString().slice(0, 10)
}

/** "2026-12-21" → "21 de diciembre de 2026". */
export function formatLongDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number)
  return `${d} de ${MONTHS[m - 1]} de ${y}`
}

/** Último día en que vale el presupuesto emitido en `issuedOn` ("yyyy-MM-dd"). */
export function budgetValidUntil(issuedOn: string): string {
  return addDaysToDate(issuedOn, BUDGET_VALIDITY_DAYS)
}

/**
 * Nombre del archivo: "presupuesto-maria-perez-2026-12-21.pdf".
 * Sin tildes, ñ → n, minúsculas, solo letras, números y guiones, y el nombre
 * cortado a 40 caracteres. Sin nombre: "presupuesto-2026-12-21.pdf".
 */
export function budgetFileName(patientName: string, issuedOn: string): string {
  const slug = patientName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40)
    .replace(/-+$/g, "")
  return slug ? `presupuesto-${slug}-${issuedOn}.pdf` : `presupuesto-${issuedOn}.pdf`
}
