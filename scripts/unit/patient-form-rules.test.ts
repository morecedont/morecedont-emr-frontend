import { test } from "node:test"
import assert from "node:assert/strict"
import {
  EMPTY_PATIENT_FORM,
  ageLabel,
  changedFields,
  fieldList,
  findSameId,
  readPatientForm,
  sectionStatus,
  validatePatientForm,
} from "../../src/lib/patient-form-rules.ts"

const OK = { phoneDigits: 10, emailOk: true, today: "2026-12-22" }
const data = { ...EMPTY_PATIENT_FORM, fullName: "Ana Pérez", phone: "+584121234567", noEmail: true }

test("validatePatientForm: nombre, teléfono y correo son obligatorios; el resto no", () => {
  assert.deepEqual(validatePatientForm(data, OK), {})
  const errors = validatePatientForm({ ...data, fullName: " Al " }, { ...OK, phoneDigits: 6, emailOk: false })
  assert.deepEqual(Object.keys(errors), ["fullName", "phone", "email"])
})

test("validatePatientForm: la fecha de nacimiento no puede ser futura ni inventada", () => {
  for (const dateOfBirth of ["2026-12-23", "2001-02-30", "ayer"]) {
    assert.ok(validatePatientForm({ ...data, dateOfBirth }, OK).dateOfBirth, dateOfBirth)
  }
  assert.equal(validatePatientForm({ ...data, dateOfBirth: "2026-12-22" }, OK).dateOfBirth, undefined)
})

test("readPatientForm: rechaza lo que no tiene la forma esperada", () => {
  assert.equal(readPatientForm(null), null)
  assert.equal(readPatientForm({ ...data, fullName: 5 }), null)
  assert.equal(readPatientForm({ ...data, noEmail: "sí" }), null)
  assert.equal(readPatientForm({ ...data, address: "a".repeat(501) }), null)
  assert.equal(readPatientForm({ ...data, fullName: "  Ana  " })?.fullName, "Ana")
})

test("findSameId: compara solo los números y salta al mismo paciente", () => {
  const list = [{ id: "a", id_number: "V-12.345.678" }, { id: "b", id_number: null }]
  assert.equal(findSameId(list, "v12345678")?.id, "a")
  assert.equal(findSameId(list, "v12345678", "a"), null)
  assert.equal(findSameId(list, "V-"), null)
})

test("sectionStatus: completo, parcial y vacío", () => {
  assert.deepEqual(sectionStatus(EMPTY_PATIENT_FORM, 3), { complete: false, label: "Sin registrar" })
  assert.deepEqual(sectionStatus(data, 1), { complete: false, label: "1 de 6 datos" })
  assert.deepEqual(sectionStatus({ ...data, address: "Chacao" }, 2), { complete: true, label: "Completo" })
})

test("changedFields y fieldList", () => {
  assert.deepEqual(changedFields(data, { ...data }), [])
  const changed = changedFields(data, { ...data, occupation: "Docente", noEmail: false, emergencyName: "Luis" })
  assert.deepEqual(changed, ["occupation", "email", "emergencyName"])
  assert.equal(fieldList(changed), "Ocupación, Correo electrónico y Nombre del contacto")
  assert.equal(fieldList(["phone"]), "Teléfono")
})

test("ageLabel", () => {
  assert.equal(ageLabel(null), null)
  assert.equal(ageLabel(1), "Tiene 1 año")
  assert.equal(ageLabel(34), "Tiene 34 años")
})
