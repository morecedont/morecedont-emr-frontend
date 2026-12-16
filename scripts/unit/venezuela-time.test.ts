import { test } from "node:test"
import assert from "node:assert/strict"
import {
  fromVenezuela,
  venezuelaDate,
  venezuelaLongDate,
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
