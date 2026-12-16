// Prueba de src/lib/time-zone.ts: npm run test:unit (node --test, sin dependencias).
import { test } from "node:test"
import assert from "node:assert/strict"
import { dayRangeInZone, startOfMonthInZone } from "../../src/lib/time-zone.ts"

test("hoy en Venezuela empieza a las 04:00 UTC", () => {
  const { start, end } = dayRangeInZone(new Date("2026-12-15T15:00:00Z"))
  assert.equal(start.toISOString(), "2026-12-15T04:00:00.000Z")
  assert.equal(end.toISOString(), "2026-12-16T04:00:00.000Z")
})

test("a las 9:00 p. m. de Venezuela (01:00 UTC del día siguiente) sigue siendo hoy", () => {
  const { start, end } = dayRangeInZone(new Date("2026-12-16T01:00:00Z"))
  assert.equal(start.toISOString(), "2026-12-15T04:00:00.000Z")
  assert.equal(end.toISOString(), "2026-12-16T04:00:00.000Z")
})

test("una cita a las 9:00 p. m. cae dentro de hoy", () => {
  const { start, end } = dayRangeInZone(new Date("2026-12-15T13:00:00Z"))
  const cita = new Date("2026-12-16T01:00:00Z") // 15 dic, 9:00 p. m. en Caracas
  assert.ok(cita >= start && cita < end)
})

test("el mes empieza a las 04:00 UTC del día 1, y -1 da el mes anterior", () => {
  const now = new Date("2026-12-01T02:00:00Z") // todavía 30 nov en Caracas
  assert.equal(startOfMonthInZone(now).toISOString(), "2026-11-01T04:00:00.000Z")
  assert.equal(startOfMonthInZone(now, -1).toISOString(), "2026-10-01T04:00:00.000Z")
})

test("el mes anterior a enero es diciembre del año pasado", () => {
  const now = new Date("2027-01-10T12:00:00Z")
  assert.equal(startOfMonthInZone(now, -1).toISOString(), "2026-12-01T04:00:00.000Z")
})

test("con una zona con horario de verano el día dura lo que corresponde", () => {
  // 8 mar 2026: en Nueva York el reloj salta de 2:00 a 3:00 (día de 23 horas).
  const { start, end } = dayRangeInZone(new Date("2026-03-08T15:00:00Z"), "America/New_York")
  assert.equal(start.toISOString(), "2026-03-08T05:00:00.000Z")
  assert.equal(end.toISOString(), "2026-03-09T04:00:00.000Z")
})
