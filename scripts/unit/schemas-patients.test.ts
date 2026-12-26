// Prueba de src/lib/schemas/patients.ts: npm run test:unit (node --test).
import { test } from "node:test"
import assert from "node:assert/strict"
import { parseInput } from "../../src/lib/schemas/common.ts"
import {
  PATIENT_LABELS,
  emergencyDataSchema,
  newAppointmentSchema,
  newPatientAppointmentSchema,
  personalDataSchema,
  transferNotesSchema,
  updateAppointmentSchema,
} from "../../src/lib/schemas/patients.ts"

const parse = (schema: Parameters<typeof parseInput>[0], input: unknown) => parseInput(schema, input, PATIENT_LABELS)
const ok = (r: ReturnType<typeof parse>) => assert.ok("data" in r, "error" in r ? r.error : "")
const fails = (r: ReturnType<typeof parse>, includes: string) => {
  assert.ok("error" in r, "se esperaba un error")
  assert.match(r.error, new RegExp(includes))
}

const ID = "6f1c2a8e-3b4d-4e5f-8a9b-0c1d2e3f4a5b"

// Lo que manda hoy el alta de paciente (NewPatientWizard, Step2EmergencyContact).
const personal = {
  fullName: "Paciente de prueba", idNumber: "", dateOfBirth: "", gender: "", bloodType: "",
  occupation: "", phone: "", email: "", noEmail: true, address: "",
}
const emergency = { emergencyContact: "", emergencyPhone: "", lastDentalVisit: "", clinicId: "", currency: "USD" }

// Lo que manda hoy el modal de citas (AppointmentModal).
const appointment = {
  patientId: ID, clinicId: ID, scheduledAt: "2026-12-22T14:00:00.000Z", durationMinutes: 30,
  treatmentType: "Control", notes: null, gcalSyncEnabled: true,
}
const newPatient = {
  fullName: "Paciente nuevo", phone: "+58 412 1234567", email: null, noEmail: true, referredBy: null,
  approximateAge: null, clinicId: ID, scheduledAt: "2026-12-22T14:00:00.000Z", durationMinutes: 30,
  reasonForVisit: "Control", gcalSyncEnabled: false,
}

test("acepta lo que mandan hoy los formularios", () => {
  ok(parse(personalDataSchema, personal))
  ok(parse(personalDataSchema, { ...personal, dateOfBirth: "1990-05-17" }))
  ok(parse(emergencyDataSchema, emergency))
  ok(parse(emergencyDataSchema, { ...emergency, clinicId: ID, lastDentalVisit: "2025-01-10" }))
  ok(parse(newAppointmentSchema, appointment))
  ok(parse(updateAppointmentSchema, { ...appointment, id: ID }))
  ok(parse(newPatientAppointmentSchema, newPatient))
  ok(parse(transferNotesSchema, undefined))
  ok(parse(transferNotesSchema, "Se muda de ciudad"))
})

test("el nombre es obligatorio y se guarda sin espacios de más", () => {
  fails(parse(personalDataSchema, { ...personal, fullName: "   " }), "Completa el campo Nombre")
  const r = parse(personalDataSchema, { ...personal, fullName: "  Ana Pérez " })
  ok(r)
  if ("data" in r) assert.equal(r.data.fullName, "Ana Pérez")
})

test("moneda: vacía queda null (el alta usa USD); otra que no existe da error", () => {
  const r = parse(emergencyDataSchema, { ...emergency, currency: "" })
  ok(r)
  if ("data" in r) assert.equal(r.data.currency, null)
  fails(parse(emergencyDataSchema, { ...emergency, currency: "BTC" }), "Moneda")
})

test("los ids tienen que tener formato de id de la base", () => {
  fails(parse(newAppointmentSchema, { ...appointment, patientId: "1 or 1=1" }), "Paciente")
  fails(parse(emergencyDataSchema, { ...emergency, clinicId: "otra-clinica" }), "Clínica")
  fails(parse(updateAppointmentSchema, { ...appointment, id: "" }), "Cita")
})

test("textos con tope y tipos correctos", () => {
  fails(parse(personalDataSchema, { ...personal, address: "x".repeat(501) }), "El campo Dirección puede tener hasta 500 caracteres")
  fails(parse(newAppointmentSchema, { ...appointment, notes: "x".repeat(10_001) }), "Notas")
  fails(parse(newAppointmentSchema, { ...appointment, gcalSyncEnabled: "true" }), "Google Calendar")
  fails(parse(newPatientAppointmentSchema, { ...newPatient, approximateAge: "40" }), "Edad aproximada")
  fails(parse(personalDataSchema, { ...personal, dateOfBirth: "17/05/1990" }), "Fecha de nacimiento")
  fails(parse(transferNotesSchema, "x".repeat(10_001)), "No se pudo guardar")
})

test("descarta las claves de más (por ejemplo, otro doctor)", () => {
  const r = parse(newAppointmentSchema, { ...appointment, doctor_id: ID, status: "completed" })
  ok(r)
  if ("data" in r) {
    assert.equal("doctor_id" in r.data, false)
    assert.equal("status" in r.data, false)
  }
})
