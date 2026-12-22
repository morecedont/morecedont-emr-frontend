// Prueba del texto de los eventos de Google Calendar (src/lib/calendar-event-text.ts): npm run test:unit.
import { test } from "node:test"
import assert from "node:assert/strict"
import { calendarEventText, nameInitials } from "../../src/lib/calendar-event-text.ts"

test("iniciales: como mucho dos, con acentos y ñ", () => {
  assert.equal(nameInitials("Juan Pérez García"), "J. P.")
  assert.equal(nameInitials("  ángela   ñúñez "), "Á. Ñ.")
  assert.equal(nameInitials("Ana"), "A.")
  assert.equal(nameInitials("María-José (hija) López"), "M. H.")
  assert.equal(nameInitials(""), "")
  assert.equal(nameInitials(null), "")
  assert.equal(nameInitials("123 ."), "")
})

test("el evento no lleva el nombre completo ni el tratamiento", () => {
  const t = calendarEventText("Juan Pérez García", "https://morecedont.vercel.app/")
  assert.equal(t.summary, "Cita Morecedont · J. P.")
  assert.equal(t.description, "Los datos de la cita y del paciente están en Morecedont: https://morecedont.vercel.app/agenda")
  for (const part of ["Juan", "Pérez", "García"]) {
    assert.ok(!t.summary.includes(part) && !t.description.includes(part), part)
  }
})

test("sin nombre ni link", () => {
  assert.deepEqual(calendarEventText(null), {
    summary: "Cita Morecedont",
    description: "Los datos de la cita y del paciente están en Morecedont.",
  })
})
