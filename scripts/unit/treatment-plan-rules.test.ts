// Prueba de src/lib/treatment-plan-rules.ts: npm run test:unit (node --test, sin dependencias).
import { test } from "node:test"
import assert from "node:assert/strict"
import { assignItemNumbers, MAX_ITEM_NUMBER } from "../../src/lib/treatment-plan-rules.ts"

test("sin tratamientos de otros, numera desde 1", () => {
  assert.deepEqual(assignItemNumbers(3, []), [1, 2, 3])
  assert.deepEqual(assignItemNumbers(0, []), [])
})

test("salta los números que usan los tratamientos de otros doctores", () => {
  assert.deepEqual(assignItemNumbers(3, [1, 2]), [3, 4, 5])
  assert.deepEqual(assignItemNumbers(3, [2, 4]), [1, 3, 5])
})

test("si no alcanzan los 33 números, devuelve null", () => {
  const all = Array.from({ length: MAX_ITEM_NUMBER - 1 }, (_, i) => i + 1)
  assert.deepEqual(assignItemNumbers(1, all), [MAX_ITEM_NUMBER])
  assert.equal(assignItemNumbers(2, all), null)
  assert.equal(assignItemNumbers(MAX_ITEM_NUMBER + 1, []), null)
})
