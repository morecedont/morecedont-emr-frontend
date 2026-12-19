import { test } from "node:test"
import assert from "node:assert/strict"
import { appointmentSequence, buildAppointmentIcs } from "../../src/lib/appointment-ics.ts"

const base = {
  appointmentId: "11111111-2222-3333-4444-555555555555",
  sequence: 0,
  method: "REQUEST" as const,
  start: new Date("2026-12-16T14:00:00Z"),
  durationMinutes: 30,
  summary: "Cita con Dra. Prueba",
  location: "Clínica Centro, Av. 1, local 2",
  organizer: { name: "Dra. Prueba", email: "doctora@local.test" },
  attendee: { name: "Paciente Prueba", email: "paciente@local.test" },
  now: new Date("2026-12-15T12:00:00Z"),
}

const unfold = (ics: string) => ics.replace(/\r\n /g, "")

test("una cita nueva: REQUEST, UID fijo, hora en UTC y fin según la duración", () => {
  const ics = buildAppointmentIcs(base)
  assert.ok(ics.endsWith("\r\n"))
  assert.ok(!/[^\r]\n/.test(ics), "todas las líneas terminan en CRLF")
  const lines = unfold(ics).split("\r\n")
  assert.ok(lines.includes("METHOD:REQUEST"))
  assert.ok(lines.includes(`UID:${base.appointmentId}@morecedont.online`))
  assert.ok(lines.includes("DTSTART:20261216T140000Z"))
  assert.ok(lines.includes("DTEND:20261216T143000Z"))
  assert.ok(lines.includes("DTSTAMP:20261215T120000Z"))
  assert.ok(lines.includes("STATUS:CONFIRMED"))
  assert.ok(lines.includes("SEQUENCE:0"))
  assert.ok(lines.includes("LOCATION:Clínica Centro\\, Av. 1\\, local 2"))
})

test("cancelar: CANCEL y STATUS:CANCELLED con el mismo UID", () => {
  const lines = unfold(buildAppointmentIcs({ ...base, method: "CANCEL", sequence: 5 })).split("\r\n")
  assert.ok(lines.includes("METHOD:CANCEL"))
  assert.ok(lines.includes("STATUS:CANCELLED"))
  assert.ok(lines.includes("SEQUENCE:5"))
  assert.ok(lines.includes(`UID:${base.appointmentId}@morecedont.online`))
})

test("escapa el texto y no deja que un nombre meta líneas nuevas", () => {
  const ics = buildAppointmentIcs({
    ...base,
    summary: "Cita; con\nsalto",
    attendee: { name: 'Ana "X"\r\nATTENDEE:mailto:otro@x.com', email: "a@local.test" },
  })
  const lines = unfold(ics).split("\r\n")
  assert.ok(lines.includes(String.raw`SUMMARY:Cita\; con\nsalto`))
  assert.equal(lines.filter((l) => l.startsWith("ATTENDEE")).length, 1)
})

test("corta las líneas largas a 75 bytes", () => {
  const ics = buildAppointmentIcs({ ...base, location: "Clínica ñ ".repeat(30) })
  for (const line of ics.split("\r\n")) {
    assert.ok(new TextEncoder().encode(line).length <= 75, line)
  }
  assert.ok(unfold(ics).includes(`LOCATION:${"Clínica ñ ".repeat(30)}`))
})

test("SEQUENCE crece con cada cambio de la cita", () => {
  const created = new Date("2026-12-15T12:00:00Z")
  assert.equal(appointmentSequence(created, created), 0)
  assert.equal(appointmentSequence(created, new Date("2026-12-15T12:00:42.900Z")), 42)
  assert.equal(appointmentSequence(created, new Date("2026-12-15T11:00:00Z")), 0)
})
