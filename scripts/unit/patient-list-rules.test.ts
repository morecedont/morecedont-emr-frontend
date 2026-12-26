import { test } from "node:test"
import assert from "node:assert/strict"
import {
  STATUS_FILTERS,
  emptyKind,
  inProgressTitle,
  listSummary,
  medicalAlerts,
  noResultsText,
  pageRange,
  patientAge,
  rowSubtitle,
  visitDate,
  visitDateFull,
} from "../../src/lib/patient-list-rules.ts"

test("listSummary: cuenta pacientes y los de primera consulta", () => {
  assert.equal(listSummary(0, 0), "Todavía no tienes pacientes registrados.")
  assert.equal(listSummary(1, 0), "1 paciente.")
  assert.equal(listSummary(10, 0), "10 pacientes.")
  assert.equal(listSummary(10, 1), "10 pacientes · 1 espera su primera consulta.")
  assert.equal(listSummary(10, 2), "10 pacientes · 2 esperan su primera consulta.")
})

test("inProgressTitle: el plan o 'Historia clínica'", () => {
  assert.equal(inProgressTitle("Endodoncia 36"), "Endodoncia 36")
  assert.equal(inProgressTitle("  Limpieza "), "Limpieza")
  assert.equal(inProgressTitle(""), "Historia clínica")
  assert.equal(inProgressTitle(null), "Historia clínica")
})

test("rowSubtitle: primera consulta, en curso, sin tratamiento o sin visitas", () => {
  assert.equal(rowSubtitle({ status: "first_visit_pending", inProgress: "Endodoncia 36", hasVisits: true }), "Sin historia clínica")
  assert.equal(rowSubtitle({ status: "active", inProgress: "Endodoncia 36", hasVisits: true }), "Endodoncia 36")
  assert.equal(rowSubtitle({ status: "active", inProgress: null, hasVisits: true }), "Sin tratamiento en curso")
  assert.equal(rowSubtitle({ status: "inactive", inProgress: null, hasVisits: false }), "Sin visitas")
})

test("visitDate: sin año si es de este año", () => {
  assert.equal(visitDate("2026-12-09", "2026-12-21"), "9 dic")
  assert.equal(visitDate("2025-03-01", "2026-12-21"), "1 mar 2025")
})

test("visitDateFull: siempre con año", () => {
  assert.equal(visitDateFull("2026-02-04"), "4 feb 2026")
})

test("patientAge: de la fecha de nacimiento o la aproximada", () => {
  assert.equal(patientAge("2002-05-06", null, "2026-12-21"), 24)
  assert.equal(patientAge("2002-12-22", null, "2026-12-21"), 23) // cumple mañana
  assert.equal(patientAge("2002-12-21", null, "2026-12-21"), 24) // cumple hoy
  assert.equal(patientAge(null, 35, "2026-12-21"), 35)
  assert.equal(patientAge(null, null, "2026-12-21"), null)
  assert.equal(patientAge("2030-01-01", null, "2026-12-21"), null)
})

test("medicalAlerts: solo lo marcado", () => {
  assert.deepEqual(medicalAlerts(null), [])
  assert.deepEqual(medicalAlerts({ drugAllergy: false, easyBleeding: false }), [])
  assert.deepEqual(medicalAlerts({ drugAllergy: true, easyBleeding: true }), ["Alergia confirmada", "Sangrado fácil"])
})

test("emptyKind: las tres pantallas vacías", () => {
  assert.equal(emptyKind({ tab: "mine", shown: 3, mineTotal: 3, sharedTotal: 0 }), "none")
  assert.equal(emptyKind({ tab: "mine", shown: 0, mineTotal: 0, sharedTotal: 2 }), "no-patients")
  assert.equal(emptyKind({ tab: "shared", shown: 0, mineTotal: 4, sharedTotal: 0 }), "no-shared")
  assert.equal(emptyKind({ tab: "mine", shown: 0, mineTotal: 4, sharedTotal: 0 }), "no-results")
  assert.equal(emptyKind({ tab: "shared", shown: 0, mineTotal: 0, sharedTotal: 2 }), "no-results")
})

test("noResultsText: nombra lo buscado", () => {
  assert.equal(noResultsText(" Lugo "), "No encontramos “Lugo” con estos filtros.")
  assert.equal(noResultsText(""), "Prueba con otro estado o clínica.")
})

test("pageRange", () => {
  assert.equal(pageRange(1, 10, 0), "")
  assert.equal(pageRange(1, 10, 7), "1–7 de 7")
  assert.equal(pageRange(2, 10, 23), "11–20 de 23")
  assert.equal(pageRange(3, 10, 23), "21–23 de 23")
})

test("STATUS_FILTERS: valores de la URL en el orden del mockup", () => {
  assert.deepEqual(
    STATUS_FILTERS.map((f) => f.value),
    ["", "active", "first_visit", "inactive"]
  )
})
