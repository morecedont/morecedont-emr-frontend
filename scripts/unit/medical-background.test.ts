// Prueba de src/lib/medical-background-fields.ts: npm run test:unit (node --test, sin dependencias).
import { test } from "node:test"
import assert from "node:assert/strict"
import {
  BACKGROUND_BOOLEAN_FIELDS,
  BACKGROUND_TEXT_FIELDS,
  pickMedicalBackground,
} from "../../src/lib/medical-background-fields.ts"

test("descarta las claves que no son de los antecedentes (id, medical_history_id y otras)", () => {
  const picked = pickMedicalBackground({
    allergy_notes: "Penicilina",
    medical_history_id: "historia-de-otro-doctor",
    id: "00000000-0000-0000-0000-000000000000",
    medical_histories: { connect: { id: "historia-de-otro-doctor" } },
  })
  assert.equal(picked.allergy_notes, "Penicilina")
  assert.equal("medical_history_id" in picked, false)
  assert.equal("id" in picked, false)
  assert.equal("medical_histories" in picked, false)
})

test("devuelve todos los campos conocidos y nada más", () => {
  const keys = Object.keys(pickMedicalBackground({})).sort()
  assert.deepEqual(keys, [...BACKGROUND_BOOLEAN_FIELDS, ...BACKGROUND_TEXT_FIELDS].sort())
})

test("una casilla es true solo si llegó true", () => {
  const picked = pickMedicalBackground({
    cardio_heart_problems: true,
    blood_easy_bleeding: "true",
    renal_sti: 1,
    female_pregnant: false,
  })
  assert.equal(picked.cardio_heart_problems, true)
  assert.equal(picked.blood_easy_bleeding, false)
  assert.equal(picked.renal_sti, false)
  assert.equal(picked.female_pregnant, false)
})

test("los textos quedan si son texto; si no, null", () => {
  const picked = pickMedicalBackground({
    family_other: "Abuela con asma",
    clinical_observations: { $ne: "" },
    allergy_notes: null,
  })
  assert.equal(picked.family_other, "Abuela con asma")
  assert.equal(picked.clinical_observations, null)
  assert.equal(picked.allergy_notes, null)
})

test("sin datos (null, texto, lista) no rompe", () => {
  for (const input of [null, undefined, "texto", ["a"]]) {
    const picked = pickMedicalBackground(input)
    assert.equal(picked.cardio_heart_problems, false)
    assert.equal(picked.allergy_notes, null)
  }
})
