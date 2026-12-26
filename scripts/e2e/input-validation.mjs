// Entradas malas a las Server Actions (como un POST armado a mano): opción que no
// existe, número como texto, monto negativo, texto gigante, id sin formato. Cada una
// devuelve { error } con un mensaje claro, nunca un 500, y la base no cambia.
import { DOCTOR, action, check, finish, get, loginWithNewTwoFactor, q, resetTestAccounts, userId, warmUp } from "./lib.mjs"

const NAME = "Paciente Validacion E2E"
const A = await userId(DOCTOR)
const one = async (sql, args) => (await q(sql, args))[0]
const count = async (sql, args) => (await one(sql, args)).n

async function cleanup() {
  await q(`delete from patients where full_name like 'Paciente Validacion E2E%'`)
}
await resetTestAccounts(DOCTOR)
await cleanup()
await warmUp("/login", "/configurar-2fa")

const P = (await one(`insert into patients (full_name, created_by, current_doctor_id, occupation) values ($1, $2, $2, 'Docente') returning id`, [NAME, A])).id
const H = (await one(`insert into medical_histories (patient_id, doctor_id, status) values ($1, $2, 'active') returning id`, [P, A])).id
await q(`insert into treatment_items (medical_history_id, item_number, description, created_by) values ($1, 1, 'Limpieza', $2)`, [H, A])

const a = (await loginWithNewTwoFactor(DOCTOR)).j
const EDIT = `/patients/${P}/history/${H}/edit`
const VIEW = `/patients/${P}/history/${H}`
const PATIENT_EDIT = `/patients/${P}/edit`
for (const page of [EDIT, VIEW, PATIENT_EDIT, "/patients/new", "/agenda"]) await get(a, page)

const BIG = "x".repeat(10_001)
const endo = {
  toothNumber: 36, painType: null, painIntensity: 5, painQuality: null, painRelief: [],
  percussionVertical: null, percussionHorizontal: null, palpationApical: null, palpationGum: null,
  mobilityGrade: null, thermalTests: "", pulpChamber: null, canals: null, periapicalZone: null,
  pulpDiagnosis: "", periapicalDiagnosis: "", canalName: "", canalReference: "", canalLength: "",
  irrigationProtocols: [], instrumentation: [], obturation: null, sealerCement: null,
  file_initial: null, file_final: null, file_length: null, file_notes: null,
}
const exam = {
  problem_atm: false, problem_crowding: false, problem_periodontitis: false, problem_gingivitis: false,
  problem_habits: false, problem_takes_aspirin: false, problem_wisdom_extract: false, problem_other: "",
  eruption_status: null, specifications: "", observations: "", definitive_diagnosis: "", treatment_plan_notes: "",
}
const payment = { date: "2026-12-01", toothUnit: "", clinicalActivity: "Control", cost: 10, payment: 5 }
const patientData = {
  fullName: NAME, idNumber: "", dateOfBirth: "", gender: "", bloodType: "", occupation: "Docente",
  phone: "", email: "", noEmail: true, address: "",
  emergencyName: "", emergencyRelation: "", emergencyPhone: "",
}

// Rechazada = { error } con mensaje, sin 500.
async function rejected(label, page, name, args, includes) {
  const r = await action(a, page, name, args)
  const good = r.status < 500 && typeof r.error === "string" && r.error.includes(includes)
  check(label, good, r.error ?? `status ${r.status}`)
}

const endos = () => count(`select count(*)::int n from endodontics where medical_history_id=$1`, [H])
const exams = () => count(`select count(*)::int n from dental_exams where medical_history_id=$1`, [H])
const payments = () => count(`select count(*)::int n from treatment_payments where medical_history_id=$1`, [H])
const items = () => count(`select count(*)::int n from treatment_items where medical_history_id=$1`, [H])
const backgrounds = () => count(`select count(*)::int n from medical_backgrounds where medical_history_id=$1`, [H])

try {
  // ── Historia clínica ────────────────────────────────────────────────────────
  await rejected("endodoncia: una opción que no existe da error", EDIT, "saveEndodontics", [H, { ...endo, mobilityGrade: "grade_9" }, [], []], "Movilidad")
  await rejected("endodoncia: una pieza que no existe da error", EDIT, "saveEndodontics", [H, { ...endo, toothNumber: 99 }, [], []], "Pieza")
  await rejected("endodoncia: una sesión con actividad inventada da error", EDIT, "saveEndodontics", [H, endo, [{ date: "2026-12-01", activities: ["hack"], notes: "" }], []], "Actividad de la sesión")
  check("endodoncia: no se guardó nada", (await endos()) === 0)

  await rejected("examen: un texto gigante da error", EDIT, "saveDentalExam", [H, { ...exam, observations: BIG }, []], "Observaciones")
  await rejected("examen: un estado de diente inventado da error", EDIT, "saveDentalExam", [H, exam, [{ toothNumber: 11, vestibularStatus: "gold", lingualStatus: "healthy" }]], "Estado vestibular")
  check("examen: no se guardó nada", (await exams()) === 0)

  await rejected("antecedentes: un texto gigante da error", EDIT, "saveMedicalBackground", [H, { allergy_notes: BIG }], "Alergias")
  check("antecedentes: no se guardó nada", (await backgrounds()) === 0)

  await rejected("plan: un costo como texto da error", EDIT, "saveTreatmentPlan", [H, [{ itemNumber: 1, description: "Corona", cost: "10" }], []], "Costo")
  await rejected("plan: un abono negativo da error", EDIT, "saveTreatmentPlan", [H, [], [{ ...payment, payment: -5 }]], "Abono")
  check("plan: los ítems siguen como estaban", (await items()) === 1)

  await rejected("pago: un monto negativo da error", VIEW, "addPayment", [H, { ...payment, cost: -10 }], "Costo")
  await rejected("pago: una fecha que no existe da error", VIEW, "addPayment", [H, { ...payment, date: "2026-02-30" }], "Fecha")
  check("pago: no se registró nada", (await payments()) === 0)

  // ── Paciente y citas ────────────────────────────────────────────────────────
  await rejected("ficha: un nombre gigante da error", PATIENT_EDIT, "updatePatient", [P, { ...patientData, fullName: BIG }], "Revisa los datos")
  check("ficha: el nombre sigue igual", (await one(`select full_name from patients where id=$1`, [P])).full_name === NAME)

  await rejected("alta: un campo que no es texto da error", "/patients/new", "createPatient",
    [{ ...patientData, fullName: `${NAME} 2`, phone: 4241234567 }], "Revisa los datos")
  check("alta: no se creó el paciente", (await count(`select count(*)::int n from patients where full_name=$1`, [`${NAME} 2`])) === 0)

  const appointment = { patientId: P, clinicId: "1 or 1=1", scheduledAt: new Date(Date.now() + 86_400_000).toISOString(), durationMinutes: 30, treatmentType: "Control", notes: null, gcalSyncEnabled: false }
  await rejected("cita: un id sin formato da error", "/agenda", "createAppointment", [appointment], "Clínica")
  check("cita: no se creó ninguna", (await count(`select count(*)::int n from appointments where patient_id=$1`, [P])) === 0)

  // Lo que manda el formulario de verdad sigue funcionando.
  const good = await action(a, EDIT, "saveEndodontics", [H, endo, [{ date: "", activities: [], notes: "" }], []])
  check("endodoncia: con datos buenos se guarda", !good.error && good.status < 400 && (await endos()) === 1, good.error ?? "")
} finally {
  await cleanup()
  await resetTestAccounts(DOCTOR)
}
await finish()
