import { test } from "node:test"
import assert from "node:assert/strict"
import {
  fromVenezuela,
  venezuelaDate,
  venezuelaDayRange,
  venezuelaLongDate,
  venezuelaMonthStart,
  venezuelaParts,
  venezuelaTime,
  venezuelaTime12,
} from "../../src/lib/venezuela-time.ts"

test("un instante en UTC se lee en la hora de Venezuela", () => {
  // 17 dic 01:30 UTC = 16 dic 9:30 p. m. en Caracas
  assert.deepEqual(venezuelaParts(new Date("2026-12-17T01:30:00Z")), { date: "2026-12-16", time: "21:30" })
})

test("Argentina (UTC-3) no corre la hora: 10:00 en Venezuela es 11:00 en Buenos Aires", () => {
  const d = fromVenezuela("2026-12-16", "10:00")
  assert.equal(d.toISOString(), "2026-12-16T14:00:00.000Z")
  assert.equal(venezuelaTime(d), "10:00")
  assert.equal(venezuelaDate(d), "2026-12-16")
})

test("ida y vuelta de medianoche", () => {
  const d = fromVenezuela("2027-01-01")
  assert.equal(d.toISOString(), "2027-01-01T04:00:00.000Z")
  assert.deepEqual(venezuelaParts(d), { date: "2027-01-01", time: "00:00" })
})

test("fecha larga y hora de 12 horas para los correos", () => {
  // 17 dic 01:30 UTC = miércoles 16 dic, 9:30 p. m. en Caracas
  const d = new Date("2026-12-17T01:30:00Z")
  assert.equal(venezuelaLongDate(d), "miércoles 16 de diciembre de 2026")
  assert.equal(venezuelaTime12(d), "9:30 PM")
  assert.equal(venezuelaTime12(fromVenezuela("2026-12-16", "00:05")), "12:05 AM")
  assert.equal(venezuelaTime12(fromVenezuela("2026-12-16", "12:00")), "12:00 PM")
})

test("hoy en Venezuela empieza a las 04:00 UTC", () => {
  const { start, end } = venezuelaDayRange(new Date("2026-12-15T15:00:00Z"))
  assert.equal(start.toISOString(), "2026-12-15T04:00:00.000Z")
  assert.equal(end.toISOString(), "2026-12-16T04:00:00.000Z")
})

test("a las 9:00 p. m. de Venezuela (01:00 UTC del día siguiente) sigue siendo hoy", () => {
  const { start, end } = venezuelaDayRange(new Date("2026-12-16T01:00:00Z"))
  assert.equal(start.toISOString(), "2026-12-15T04:00:00.000Z")
  assert.equal(end.toISOString(), "2026-12-16T04:00:00.000Z")
  const cita = new Date("2026-12-16T01:00:00Z") // 15 dic, 9:00 p. m. en Caracas
  assert.ok(cita >= start && cita < end)
})

test("el mes empieza a las 04:00 UTC del día 1, y -1 da el mes anterior", () => {
  const now = new Date("2026-12-01T02:00:00Z") // todavía 30 nov en Caracas
  assert.equal(venezuelaMonthStart(now).toISOString(), "2026-11-01T04:00:00.000Z")
  assert.equal(venezuelaMonthStart(now, -1).toISOString(), "2026-10-01T04:00:00.000Z")
})

test("el mes anterior a enero es diciembre del año pasado", () => {
  const now = new Date("2027-01-10T12:00:00Z")
  assert.equal(venezuelaMonthStart(now, -1).toISOString(), "2026-12-01T04:00:00.000Z")
})
