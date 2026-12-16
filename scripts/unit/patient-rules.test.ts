// Prueba de src/lib/patient-rules.ts: npm run test:unit (node --test, sin dependencias).
import { test } from "node:test"
import assert from "node:assert/strict"
import {
  parseStatusFilter,
  patientStatus,
  patientStatusWhere,
} from "../../src/lib/patient-rules.ts"

const now = new Date("2026-12-15T12:00:00Z")

test("primera consulta manda aunque tenga visitas recientes", () => {
  assert.equal(patientStatus("pending_first_visit", new Date("2026-12-10"), now), "first_visit_pending")
})

test("activo: visita en los últimos 6 meses", () => {
  assert.equal(patientStatus("active", new Date("2026-07-01"), now), "active")
})

test("inactivo: la última visita fue hace más de 6 meses", () => {
  assert.equal(patientStatus("active", new Date("2026-05-01"), now), "inactive")
})

test("inactivo: un paciente sin visitas (antes Inicio y Pacientes no coincidían)", () => {
  assert.equal(patientStatus("active", null, now), "inactive")
})

test("filtro de la URL: 'pending' viejo y 'first_visit' son primera consulta", () => {
  assert.equal(parseStatusFilter("pending"), "first_visit_pending")
  assert.equal(parseStatusFilter("first_visit"), "first_visit_pending")
  assert.equal(parseStatusFilter("active"), "active")
  assert.equal(parseStatusFilter("otra-cosa"), null)
  assert.equal(parseStatusFilter(undefined), null)
})

test("la condición de Prisma usa la misma ventana de 6 meses", () => {
  const since = new Date("2026-06-15T12:00:00Z")
  assert.deepEqual(patientStatusWhere("active", now), {
    status: { not: "pending_first_visit" },
    medical_histories: { some: { created_at: { gte: since } } },
  })
  assert.deepEqual(patientStatusWhere("inactive", now), {
    status: { not: "pending_first_visit" },
    medical_histories: { none: { created_at: { gte: since } } },
  })
  assert.deepEqual(patientStatusWhere("first_visit_pending", now), { status: "pending_first_visit" })
})
