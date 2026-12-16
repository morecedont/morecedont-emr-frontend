// Prueba de src/lib/appointment-rules.ts: npm run test:unit (node --test, sin dependencias).
import { test } from "node:test"
import assert from "node:assert/strict"
import {
  findOverlaps,
  overlapWarning,
  validateAppointmentTime,
} from "../../src/lib/appointment-rules.ts"

const now = new Date("2026-12-15T14:00:00Z")

test("una cita futura con duración válida pasa", () => {
  const r = validateAppointmentTime({ scheduledAt: "2026-12-16T13:00:00Z", durationMinutes: 45 }, now)
  assert.ok("when" in r)
  assert.equal(r.durationMinutes, 45)
})

test("sin duración usa 30 minutos", () => {
  const r = validateAppointmentTime({ scheduledAt: "2026-12-16T13:00:00Z" }, now)
  assert.ok("when" in r && r.durationMinutes === 30)
})

test("fecha inválida o vacía", () => {
  assert.deepEqual(validateAppointmentTime({ scheduledAt: "no" }, now), { error: "Fecha u hora inválida" })
  assert.deepEqual(validateAppointmentTime({ scheduledAt: "" }, now), { error: "Fecha u hora inválida" })
})

test("duración fuera de 15 min a 4 h, o no entera, se rechaza", () => {
  for (const d of [0, 10, -30, 241, 600, 30.5, Number.NaN]) {
    const r = validateAppointmentTime({ scheduledAt: "2026-12-16T13:00:00Z", durationMinutes: d }, now)
    assert.ok("error" in r, `duración ${d}`)
  }
  for (const d of [15, 240]) {
    const r = validateAppointmentTime({ scheduledAt: "2026-12-16T13:00:00Z", durationMinutes: d }, now)
    assert.ok("when" in r, `duración ${d}`)
  }
})

test("una hora pasada se rechaza, con 15 minutos de margen", () => {
  assert.ok("error" in validateAppointmentTime({ scheduledAt: "2026-12-15T13:00:00Z" }, now))
  assert.ok("when" in validateAppointmentTime({ scheduledAt: "2026-12-15T13:50:00Z" }, now))
})

test("al editar, una cita pasada sin cambiar la hora se puede guardar", () => {
  const prev = new Date("2026-12-10T13:00:00Z")
  assert.ok("when" in validateAppointmentTime({ scheduledAt: prev.toISOString() }, now, prev))
  assert.ok("error" in validateAppointmentTime({ scheduledAt: "2026-12-11T13:00:00Z" }, now, prev))
})

test("cruces: se cruzan si se solapan, no si solo se tocan", () => {
  const others = [
    { id: "a", scheduled_at: new Date("2026-12-16T13:00:00Z"), duration_minutes: 60 },
    { id: "b", scheduled_at: new Date("2026-12-16T15:00:00Z"), duration_minutes: 30 },
  ]
  const at = (iso: string, d: number, ignore?: string) =>
    findOverlaps(new Date(iso), d, others, ignore).map((o) => o.id)
  assert.deepEqual(at("2026-12-16T13:30:00Z", 30), ["a"])
  assert.deepEqual(at("2026-12-16T14:00:00Z", 60), [])
  assert.deepEqual(at("2026-12-16T12:30:00Z", 30), [])
  assert.deepEqual(at("2026-12-16T13:30:00Z", 120), ["a", "b"])
  assert.deepEqual(at("2026-12-16T13:30:00Z", 30, "a"), [])
})

test("aviso de cruce", () => {
  assert.equal(overlapWarning(0), undefined)
  assert.match(overlapWarning(1)!, /otra/)
  assert.match(overlapWarning(2)!, /2 citas/)
})
