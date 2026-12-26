// Prueba de las reglas del registro de lecturas (src/lib/read-audit-rules.ts): npm run test:unit.
import { test } from "node:test"
import assert from "node:assert/strict"
import { readAuditKey, shouldRecordRead } from "../../src/lib/read-audit-rules.ts"

const base = { action: "history.viewed" as const, actorId: "doc-a", patientId: "pac-1", historyId: "his-1" }

test("la misma lectura no se repite dentro de 10 minutos", () => {
  const now = new Date("2026-12-22T12:00:00Z")
  assert.equal(shouldRecordRead(null, now), true, "primera vez")
  assert.equal(shouldRecordRead(new Date("2026-12-22T11:55:00Z"), now), false, "hace 5 minutos")
  assert.equal(shouldRecordRead(new Date("2026-12-22T11:50:00Z"), now), true, "hace 10 minutos")
  assert.equal(shouldRecordRead("roto", now), true)
})

test("la clave distingue doctor, qué, paciente, historia y archivo", () => {
  const key = readAuditKey(base)
  assert.equal(key, readAuditKey({ ...base }))
  assert.notEqual(key, readAuditKey({ ...base, actorId: "doc-b" }))
  assert.notEqual(key, readAuditKey({ ...base, historyId: "his-2" }))
  assert.notEqual(key, readAuditKey({ ...base, action: "patient.viewed" }))
  assert.notEqual(readAuditKey({ ...base, attachmentId: "a1" }), readAuditKey({ ...base, attachmentId: "a2" }))
  assert.equal(readAuditKey({ action: "patient.viewed", actorId: "d", patientId: "p" }), "patient.viewed:d:p:-:-")
})
