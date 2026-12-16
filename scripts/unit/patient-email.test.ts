// Prueba de src/lib/patient-email.ts: npm run test:unit (node --test, sin dependencias).
import { test } from "node:test"
import assert from "node:assert/strict"
import {
  PATIENT_EMAIL_ERRORS,
  isValidEmail,
  resolvePatientEmail,
} from "../../src/lib/patient-email.ts"

test("un correo válido se guarda sin espacios", () => {
  assert.deepEqual(resolvePatientEmail("  ana@correo.com ", false), { email: "ana@correo.com" })
})

test("sin correo y sin marcar la casilla, no se puede guardar", () => {
  assert.deepEqual(resolvePatientEmail("", false), { error: PATIENT_EMAIL_ERRORS.missing })
  assert.deepEqual(resolvePatientEmail("   ", false), { error: PATIENT_EMAIL_ERRORS.missing })
  assert.deepEqual(resolvePatientEmail(null, false), { error: PATIENT_EMAIL_ERRORS.missing })
})

test("con la casilla 'No tiene correo' se guarda null, aunque haya texto", () => {
  assert.deepEqual(resolvePatientEmail("", true), { email: null })
  assert.deepEqual(resolvePatientEmail("ana@correo.com", true), { email: null })
})

test("un correo mal escrito se rechaza", () => {
  for (const v of ["ana", "ana@", "ana@correo", "ana correo@x.com", "@correo.com", "ana@correo.c"]) {
    assert.deepEqual(resolvePatientEmail(v, false), { error: PATIENT_EMAIL_ERRORS.invalid }, v)
  }
})

test("un correo de más de 254 caracteres se rechaza", () => {
  assert.equal(isValidEmail("a".repeat(250) + "@x.com"), false)
})
