// Prueba de src/lib/decimal.ts: npm run test:unit (node --test, sin dependencias).
import { test } from "node:test"
import assert from "node:assert/strict"
import { formatDecimal, parseDecimal, sanitizeDecimalInput } from "../../src/lib/decimal.ts"

test("la coma pasa a número con punto", () => {
  assert.equal(parseDecimal("20,5"), 20.5)
  assert.equal(parseDecimal("10,25"), 10.25)
  assert.equal(parseDecimal("0,5"), 0.5)
  assert.equal(parseDecimal("20"), 20)
  assert.equal(parseDecimal("0"), 0)
})

test("un punto al escribir se toma como coma", () => {
  assert.equal(sanitizeDecimalInput("20.5"), "20,5")
  assert.equal(parseDecimal("20.5"), 20.5)
})

test("al pegar con separador de miles, los puntos se quitan", () => {
  assert.equal(sanitizeDecimalInput("1.000,50"), "1000,50")
  assert.equal(parseDecimal("1.250,75"), 1250.75)
})

test("solo se aceptan dígitos y una coma", () => {
  assert.equal(sanitizeDecimalInput("2a0b,5mm"), "20,5")
  assert.equal(sanitizeDecimalInput("-5"), "5")
  assert.equal(sanitizeDecimalInput("1,2,3"), "1,23")
  assert.equal(sanitizeDecimalInput(" 1 2 "), "12")
  assert.equal(sanitizeDecimalInput(""), "")
  assert.equal(sanitizeDecimalInput(null), "")
  assert.equal(sanitizeDecimalInput(undefined), "")
})

test("una coma al final todavía vale como el entero", () => {
  assert.equal(sanitizeDecimalInput("20,"), "20,")
  assert.equal(parseDecimal("20,"), 20)
})

test("vacío o sin dígitos no es un número", () => {
  assert.equal(parseDecimal(""), null)
  assert.equal(parseDecimal("   "), null)
  assert.equal(parseDecimal(","), null)
  assert.equal(parseDecimal("abc"), null)
  assert.equal(parseDecimal(null), null)
  assert.equal(parseDecimal(undefined), null)
})

test("de número a texto con coma", () => {
  assert.equal(formatDecimal(20.5), "20,5")
  assert.equal(formatDecimal(10.25), "10,25")
  assert.equal(formatDecimal(20), "20")
  assert.equal(formatDecimal("20.50"), "20,5")
})

test("con decimales fijos, para montos", () => {
  assert.equal(formatDecimal(10.5, { fixed: 2 }), "10,50")
  assert.equal(formatDecimal(10, { fixed: 2 }), "10,00")
  assert.equal(formatDecimal("450", { fixed: 2 }), "450,00")
})

test("vacío o inválido se muestra vacío", () => {
  assert.equal(formatDecimal(null), "")
  assert.equal(formatDecimal(undefined), "")
  assert.equal(formatDecimal(""), "")
  assert.equal(formatDecimal("abc"), "")
  assert.equal(formatDecimal(Number.NaN), "")
})

test("ida y vuelta: lo escrito se guarda y se vuelve a mostrar igual", () => {
  for (const s of ["20,5", "10,25", "0,5", "7"]) {
    assert.equal(formatDecimal(parseDecimal(s)), s)
  }
})
