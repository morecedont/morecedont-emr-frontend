// Prueba de src/lib/patient-access-rules.ts: npm run test:unit (node --test, sin dependencias).
import { test } from "node:test"
import assert from "node:assert/strict"
import {
  canEditHistories,
  canReadHistory,
  canReadPatient,
  canSeeAmount,
  isAccessLevel,
  isOwner,
  resolvePatientRole,
} from "../../src/lib/patient-access-rules.ts"

const A = "doctor-a", B = "doctor-b"

test("el doctor actual es owner, aunque además tenga una fila de acceso", () => {
  assert.equal(resolvePatientRole(A, null, A), "owner")
  assert.equal(resolvePatientRole(A, "view", A), "owner")
})

test("con acceso compartido, el rol es el nivel", () => {
  assert.equal(resolvePatientRole(A, "view", B), "view")
  assert.equal(resolvePatientRole(A, "edit", B), "edit")
})

test("sin acceso, o con un nivel desconocido, no hay rol", () => {
  assert.equal(resolvePatientRole(A, null, B), null)
  assert.equal(resolvePatientRole(A, undefined, B), null)
  assert.equal(resolvePatientRole(A, "owner", B), null)
  assert.equal(resolvePatientRole(A, "admin", B), null)
  assert.equal(resolvePatientRole(null, null, B), null)
})

test("view lee pero no edita; edit lee y edita; ninguno es owner", () => {
  assert.deepEqual([canReadPatient("view"), canEditHistories("view"), isOwner("view")], [true, false, false])
  assert.deepEqual([canReadPatient("edit"), canEditHistories("edit"), isOwner("edit")], [true, true, false])
  assert.deepEqual([canReadPatient("owner"), canEditHistories("owner"), isOwner("owner")], [true, true, true])
  assert.deepEqual([canReadPatient(null), canEditHistories(null), isOwner(null)], [false, false, false])
})

test("una historia la lee quien tiene acceso al paciente o quien la creó", () => {
  assert.equal(canReadHistory(null, true), true)
  assert.equal(canReadHistory(null, false), false)
  assert.equal(canReadHistory("view", false), true)
})

test("solo view y edit son niveles válidos", () => {
  assert.equal(isAccessLevel("view"), true)
  assert.equal(isAccessLevel("edit"), true)
  assert.equal(isAccessLevel("owner"), false)
  assert.equal(isAccessLevel(""), false)
  assert.equal(isAccessLevel(undefined), false)
})

test("cada monto (tratamiento o pago) lo ve solo quien lo escribió", () => {
  assert.equal(canSeeAmount(A, A), true)
  assert.equal(canSeeAmount(A, B), false)
  assert.equal(canSeeAmount(null, A), false)
  assert.equal(canSeeAmount(undefined, A), false)
})
