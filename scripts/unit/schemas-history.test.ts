// Prueba de src/lib/schemas/history.ts y common.ts: npm run test:unit (node --test).
import { test } from "node:test"
import assert from "node:assert/strict"
import { parseInput, TEXT_LONG } from "../../src/lib/schemas/common.ts"
import {
  HISTORY_LABELS,
  backgroundTextsSchema,
  canalsSchema,
  dentalExamSchema,
  endoSessionsSchema,
  endodonticSchema,
  singlePaymentSchema,
  toothRecordsSchema,
  treatmentItemsSchema,
  treatmentPaymentsSchema,
} from "../../src/lib/schemas/history.ts"

const parse = (schema: Parameters<typeof parseInput>[0], input: unknown) => parseInput(schema, input, HISTORY_LABELS)
const ok = (r: ReturnType<typeof parse>) => assert.ok("data" in r, "error" in r ? r.error : "")
const fails = (r: ReturnType<typeof parse>, includes: string) => {
  assert.ok("error" in r, "se esperaba un error")
  assert.match(r.error, new RegExp(includes))
}

// Lo que manda hoy el formulario de endodoncia (Step5Endodontics.buildData).
const endo = {
  toothNumber: 36, painType: "spontaneous", painIntensity: 7, painQuality: null, painRelief: ["cold"],
  percussionVertical: "positive", percussionHorizontal: null, palpationApical: null, palpationGum: null,
  mobilityGrade: null, thermalTests: "", pulpChamber: "normal", canals: null, periapicalZone: null,
  pulpDiagnosis: "", periapicalDiagnosis: "", canalName: "", canalReference: "", canalLength: "",
  irrigationProtocols: ["Hipoclorito de sodio 5,25 %"], instrumentation: ["rotary_reciprocating"],
  obturation: null, sealerCement: null, file_initial: "15", file_final: "40", file_length: 21.5, file_notes: null,
}

const exam = {
  problem_atm: false, problem_crowding: true, problem_periodontitis: false, problem_gingivitis: false,
  problem_habits: false, problem_takes_aspirin: false, problem_wisdom_extract: false, problem_other: "",
  eruption_status: null, specifications: "", observations: "Sin hallazgos", definitive_diagnosis: "",
  treatment_plan_notes: "",
}

test("acepta lo que manda hoy el formulario de endodoncia", () => {
  ok(parse(endodonticSchema, endo))
  ok(parse(endoSessionsSchema, [{ date: "", activities: [], notes: "" }, { date: "2026-12-01", activities: ["opening"], notes: "" }]))
  ok(parse(canalsSchema, [{ canal_code: "MV", canal_label: "Mesiovestibular", reference: "", length_mm: null, notes: "" }]))
})

test("una opción vacía (\"\") queda null", () => {
  const r = parse(endodonticSchema, { ...endo, painType: "", obturation: "" })
  ok(r)
  if ("data" in r) {
    assert.equal(r.data.painType, null)
    assert.equal(r.data.obturation, null)
  }
})

test("rechaza una opción que no existe en la base", () => {
  fails(parse(endodonticSchema, { ...endo, mobilityGrade: "grade_9" }), "Revisa el campo Movilidad: tiene una opción que no existe")
  fails(parse(endodonticSchema, { ...endo, instrumentation: ["laser"] }), "Instrumentación")
  fails(parse(endoSessionsSchema, [{ date: "2026-12-01", activities: ["hack"], notes: "" }]), "Actividad de la sesión")
  fails(parse(toothRecordsSchema, [{ toothNumber: 11, vestibularStatus: "healthy", lingualStatus: "gold" }]), "Estado lingual")
})

test("el alivio del dolor no da error por valores raros (se limpian después)", () => {
  ok(parse(endodonticSchema, { ...endo, painRelief: ["cold", "no-existe", "cold"] }))
})

test("la pieza tiene que ser FDI", () => {
  for (const n of [11, 18, 48, 51, 55, 85]) ok(parse(endodonticSchema, { ...endo, toothNumber: n }))
  for (const n of [0, 10, 19, 49, 56, 90, 36.5]) fails(parse(endodonticSchema, { ...endo, toothNumber: n }), "[Pp]ieza")
})

test("números: sin negativos, sin texto y dentro del rango", () => {
  fails(parse(endodonticSchema, { ...endo, painIntensity: 11 }), "Intensidad del dolor")
  fails(parse(endodonticSchema, { ...endo, file_length: -1 }), "Longitud de la lima")
  fails(parse(endodonticSchema, { ...endo, file_length: "21" }), "Longitud de la lima")
  fails(parse(treatmentItemsSchema, [{ itemNumber: 1, description: "Limpieza", cost: -5 }]), "Costo")
  fails(parse(treatmentPaymentsSchema, [{ date: "2026-12-01", toothUnit: "", clinicalActivity: "Control", cost: 10, payment: Infinity }]), "Abono")
})

test("textos con tope", () => {
  const big = "a".repeat(TEXT_LONG + 1)
  fails(parse(dentalExamSchema, { ...exam, observations: big }), "El campo Observaciones puede tener hasta 10.000 caracteres")
  fails(parse(backgroundTextsSchema, { family_other: null, clinical_observations: null, allergy_notes: big }), "Alergias")
  ok(parse(dentalExamSchema, { ...exam, observations: "a".repeat(TEXT_LONG) }))
})

test("fechas: AAAA-MM-DD que existan", () => {
  ok(parse(singlePaymentSchema, { date: "2026-02-28", toothUnit: "", clinicalActivity: "Control", cost: 10, payment: 5 }))
  fails(parse(singlePaymentSchema, { date: "2026-02-30", toothUnit: "", clinicalActivity: "Control", cost: 10, payment: 5 }), "Revisa el campo Fecha: la fecha no es válida")
  fails(parse(singlePaymentSchema, { date: "", toothUnit: "", clinicalActivity: "Control", cost: 10, payment: 5 }), "Fecha")
  fails(parse(singlePaymentSchema, { date: "2026-02-01", toothUnit: "", clinicalActivity: "  ", cost: 10, payment: 5 }), "Completa el campo Actividad clínica")
})

test("listas con tope de filas", () => {
  const rows = Array.from({ length: 53 }, () => ({ toothNumber: 11, vestibularStatus: "healthy", lingualStatus: "healthy" }))
  fails(parse(toothRecordsSchema, rows), "filas")
})

test("descarta las claves de más", () => {
  const r = parse(dentalExamSchema, { ...exam, medical_history_id: "otra", id: "x" })
  ok(r)
  if ("data" in r) {
    assert.equal("medical_history_id" in r.data, false)
    assert.equal("id" in r.data, false)
  }
})

test("una entrada que no es objeto da error, no excepción", () => {
  for (const input of [null, undefined, "texto", 42]) fails(parse(dentalExamSchema, input), "No se pudo guardar")
})
