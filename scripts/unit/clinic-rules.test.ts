// Prueba de src/lib/clinic-rules.ts: npm run test:unit (node --test, sin dependencias).
import { test } from "node:test"
import assert from "node:assert/strict"
import {
  CLINIC_ERRORS,
  cleanClinicInput,
  clinicDeleteBlock,
  clinicNameKey,
  isDuplicateClinicName,
  normalizeClinicName,
} from "../../src/lib/clinic-rules.ts"

const own = [
  { id: "a1", name: "Clínica Dental Altamira" },
  { id: "a2", name: "Centro Odontológico El Rosal" },
]

test("el nombre se guarda sin espacios de más", () => {
  assert.equal(normalizeClinicName("  Clínica   Dental  Altamira "), "Clínica Dental Altamira")
})

test("nombre repetido propio: sin importar mayúsculas ni espacios", () => {
  assert.equal(isDuplicateClinicName("clínica dental  ALTAMIRA", own), true)
})

test("el mismo nombre que la clínica de otro doctor no cuenta: solo se compara con las propias", () => {
  // `own` son solo las clínicas del doctor de la sesión; las de otros no se pasan.
  assert.equal(isDuplicateClinicName("Consultorio Los Palos Grandes", own), false)
})

test("al editar, la misma clínica no cuenta como repetida", () => {
  assert.equal(isDuplicateClinicName("Clínica Dental Altamira", own, "a1"), false)
  assert.equal(isDuplicateClinicName("Clínica Dental Altamira", own, "a2"), true)
})

test("la clave de comparación ignora mayúsculas y espacios", () => {
  assert.equal(clinicNameKey(" CLÍNICA  dental "), clinicNameKey("Clínica Dental"))
})

test("validación: nombre corto, teléfono corto y datos limpios", () => {
  assert.deepEqual(cleanClinicInput({ name: " ab " }), { error: CLINIC_ERRORS.name })
  assert.deepEqual(cleanClinicInput({ name: "Clínica Sur", phone: "12345" }), { error: CLINIC_ERRORS.phone })
  assert.deepEqual(cleanClinicInput({ name: "Clínica Sur", phone: "<script>12345678" }), { error: CLINIC_ERRORS.phone })
  assert.deepEqual(cleanClinicInput({ name: "Clínica  Sur", address: "  ", phone: "+58 212 555-0101" }), {
    data: { name: "Clínica Sur", address: null, phone: "+58 212 555-0101" },
  })
})

test("eliminar: solo sin historias ni citas", () => {
  assert.equal(clinicDeleteBlock(0, 0), null)
  assert.match(clinicDeleteBlock(1, 0) ?? "", /1 historia que la usan/)
  assert.match(clinicDeleteBlock(2, 3) ?? "", /2 historias y 3 citas/)
  assert.match(clinicDeleteBlock(0, 1) ?? "", /1 cita que la usan/)
})
