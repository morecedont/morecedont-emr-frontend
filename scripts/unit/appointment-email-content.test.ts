import { test } from "node:test"
import assert from "node:assert/strict"
import { buildAppointmentNotice, type AppointmentNoticeInput } from "../../src/lib/appointment-email-content.ts"

const base: AppointmentNoticeInput = {
  kind: "scheduled",
  audience: "patient",
  when: { date: "miércoles 16 de diciembre de 2026", start: "10:00 AM", end: "10:30 AM" },
  patientName: "Ana Prueba Rivas",
  patientEmail: "ana@local.test",
  doctorName: "Dra. Prueba",
  clinicName: "Clínica Centro",
  clinicAddress: "Av. 1",
  withCalendarFile: true,
}

test("al paciente: asunto con la fecha y saludo por el nombre", () => {
  const n = buildAppointmentNotice(base)
  assert.equal(n.subject, "Tu cita: miércoles 16 de diciembre de 2026, 10:00 AM")
  assert.match(n.text, /Hola, Ana\./)
  assert.match(n.text, /Clínica Centro/)
})

test("asuntos de cambio y cancelación, al paciente y al doctor", () => {
  assert.match(buildAppointmentNotice({ ...base, kind: "rescheduled" }).subject, /^Tu cita cambió: /)
  assert.match(buildAppointmentNotice({ ...base, kind: "cancelled" }).subject, /^Tu cita fue cancelada: /)
  const doc = { ...base, audience: "doctor" as const }
  assert.match(buildAppointmentNotice(doc).subject, /^Cita agendada: Ana Prueba Rivas, /)
  assert.match(buildAppointmentNotice({ ...doc, kind: "rescheduled" }).subject, /^Cita cambiada: /)
  assert.match(buildAppointmentNotice({ ...doc, kind: "cancelled" }).subject, /^Cita cancelada: /)
})

test("el cambio muestra la hora de antes", () => {
  const n = buildAppointmentNotice({
    ...base,
    kind: "rescheduled",
    previous: { date: "martes 15 de diciembre de 2026", start: "9:00 AM", end: "9:30 AM" },
  })
  assert.match(n.text, /Martes 15 de diciembre de 2026, de 9:00 AM a 9:30 AM/)
  assert.match(n.html, /line-through/)
})

test("al doctor le dice si el paciente no tiene correo", () => {
  const n = buildAppointmentNotice({ ...base, audience: "doctor", patientEmail: null })
  assert.match(n.text, /no tiene correo/)
})

test("escapa el HTML de los nombres", () => {
  const n = buildAppointmentNotice({ ...base, patientName: "<b>Ana</b>", clinicName: "A & B" })
  assert.ok(!n.html.includes("<b>Ana</b>"))
  assert.ok(n.html.includes("&lt;b&gt;Ana&lt;/b&gt;"))
  assert.ok(n.html.includes("A &amp; B"))
})
