// Alivio del dolor con varias opciones: saveEndodontics guarda la lista
// (incluida "sweet"), descarta lo que no es del enum y los repetidos, y una lista
// vacía queda vacía. La historia muestra las opciones guardadas.
import { DOCTOR, action, check, finish, get, loginWithNewTwoFactor, q, resetTestAccounts, userId, warmUp } from "./lib.mjs"

const NAME = "Paciente Alivio E2E"
const A = await userId(DOCTOR)

async function cleanup() {
  await q(`delete from patients where full_name = $1`, [NAME])
}
await resetTestAccounts(DOCTOR)
await cleanup()
await warmUp("/login", "/configurar-2fa")

const one = async (sql, args) => (await q(sql, args))[0]
const P = (await one(`insert into patients (full_name, created_by, current_doctor_id) values ($1, $2, $2) returning id`, [NAME, A])).id
const H = (await one(`insert into medical_histories (patient_id, doctor_id, status) values ($1, $2, 'active') returning id`, [P, A])).id

const a = (await loginWithNewTwoFactor(DOCTOR)).j
const EDIT = `/patients/${P}/history/${H}/edit`
const VIEW = `/patients/${P}/history/${H}`
await get(a, EDIT)

const endo = (painRelief) => ({
  toothNumber: 11,
  painType: null, painIntensity: 5, painQuality: null, painRelief,
  percussionVertical: null, percussionHorizontal: null, palpationApical: null, palpationGum: null,
  mobilityGrade: null, thermalTests: "", pulpChamber: null, canals: null, periapicalZone: null,
  pulpDiagnosis: "", periapicalDiagnosis: "", canalName: "", canalReference: "", canalLength: "",
  irrigationProtocols: [], instrumentation: [], obturation: null, sealerCement: null,
  file_initial: null, file_final: null, file_length: null, file_notes: null,
})
const saved = async () =>
  (await one(`select pain_relief::text r from endodontics where medical_history_id = $1 and tooth_number = 11`, [H]))?.r

try {
  const r1 = await action(a, EDIT, "saveEndodontics", [H, endo(["sweet", "cold", "inventado", "cold"]), [], []])
  check("guarda varias opciones sin error", !r1.error && r1.status < 400, r1.error ?? "")
  const v1 = await saved()
  check("en la base quedan frío y dulce, sin repetir ni valores inventados", v1 === "{cold,sweet}", v1)

  // La pestaña Endodoncia no es la que abre por defecto y arma la etiqueta en el
  // navegador: aquí se comprueba que la página abre y le pasa la lista a la pestaña.
  const page = await get(a, VIEW)
  check(
    "la historia abre y le pasa las dos opciones a la pestaña",
    page.status === 200 && /\\?"pain_relief\\?":\[\\?"cold\\?",\\?"sweet\\?"\]/.test(page.html),
    String(page.status)
  )

  const r2 = await action(a, EDIT, "saveEndodontics", [H, endo([]), [], []])
  check("guardar sin opciones no da error", !r2.error && r2.status < 400, r2.error ?? "")
  const v2 = await saved()
  check("sin opciones queda una lista vacía", v2 === "{}", v2)
} finally {
  await cleanup()
  await resetTestAccounts(DOCTOR)
}
await finish()
