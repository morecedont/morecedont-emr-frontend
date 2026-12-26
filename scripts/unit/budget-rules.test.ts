// Prueba de src/lib/budget-rules.ts: npm run test:unit (node --test, sin dependencias).
import { test } from "node:test"
import assert from "node:assert/strict"
import {
  addDaysToDate,
  budgetFileName,
  budgetRows,
  budgetTotal,
  budgetValidUntil,
  formatLongDate,
  formatMoney,
  formatMoneyWithCurrency,
} from "../../src/lib/budget-rules.ts"

test("los montos se escriben con punto de miles y coma decimal", () => {
  assert.equal(formatMoney("1234.5"), "1.234,50")
  assert.equal(formatMoney(0), "0,00")
  assert.equal(formatMoney("80"), "80,00")
  assert.equal(formatMoney(1234567.891), "1.234.567,89")
  assert.equal(formatMoney("no es número"), "0,00")
})

test("cada moneda lleva su prefijo", () => {
  assert.equal(formatMoneyWithCurrency("1234.5", "USD"), "$ 1.234,50")
  assert.equal(formatMoneyWithCurrency("80", "VES"), "Bs. 80,00")
  assert.equal(formatMoneyWithCurrency("10", "EUR"), "€ 10,00")
})

test("el total suma en centavos, sin errores de coma flotante", () => {
  const items = [
    { item_number: 1, description: "Limpieza", cost: "0.10" },
    { item_number: 2, description: "Resina", cost: "0.20" },
  ]
  assert.equal(budgetTotal(items), "0.30")
  assert.equal(budgetTotal([]), "0.00")
})

test("las filas salen ordenadas y sin ítems vacíos", () => {
  const rows = budgetRows([
    { item_number: 3, description: "Corona", cost: "300" },
    { item_number: 1, description: "Endodoncia", cost: "250" },
    { item_number: 2, description: "  ", cost: "99" },
  ])
  assert.deepEqual(rows.map((r) => r.item_number), [1, 3])
  assert.equal(budgetTotal([
    { item_number: 1, description: "Endodoncia", cost: "250" },
    { item_number: 2, description: "", cost: "99" },
  ]), "250.00")
})

test("la validez es de 30 días y cruza meses y años", () => {
  assert.equal(budgetValidUntil("2026-12-21"), "2027-01-20")
  assert.equal(addDaysToDate("2028-02-28", 1), "2028-02-29")
  assert.equal(formatLongDate("2027-01-20"), "20 de enero de 2027")
})

test("el nombre del archivo no lleva tildes, ñ ni espacios", () => {
  assert.equal(budgetFileName("María José Peña", "2026-12-21"), "presupuesto-maria-jose-pena-2026-12-21.pdf")
  assert.equal(budgetFileName("   ", "2026-12-21"), "presupuesto-2026-12-21.pdf")
  const long = budgetFileName("Nombre muy largo de un paciente con varios apellidos", "2026-12-21")
  assert.ok(long.length <= "presupuesto--2026-12-21.pdf".length + 40)
  assert.ok(!long.includes("--"))
})
