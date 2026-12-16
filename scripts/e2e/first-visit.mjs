// Primera consulta: un paciente agendado como nuevo (pending_first_visit) pasa a
// activo cuando el doctor confirma su primera historia. Crear el borrador no lo
// cambia, y confirmar la historia de un paciente ya activo lo deja como estaba.
import { DOCTOR, action, check, finish, get, loginWithNewTwoFactor, q, resetTestAccounts, userId, warmUp } from "./lib.mjs"

const NAME = "Paciente Primera Consulta E2E"
const A = await userId(DOCTOR)

async function cleanup() {
  await q(`delete from patients where full_name = $1`, [NAME])
}
await resetTestAccounts(DOCTOR)
await cleanup()
await warmUp("/login", "/configurar-2fa")

const one = async (sql, args) => (await q(sql, args))[0]
const P = (await one(
  `insert into patients (full_name, created_by, current_doctor_id, status) values ($1, $2, $2, 'pending_first_visit') returning id`,
  [NAME, A]
)).id
const H = (await one(`insert into medical_histories (patient_id, doctor_id, status) values ($1, $2, 'draft') returning id`, [P, A])).id
const status = async () => (await one(`select status::text s from patients where id = $1`, [P])).s

const a = (await loginWithNewTwoFactor(DOCTOR)).j
const VIEW = `/patients/${P}/history/${H}`
await get(a, VIEW)

try {
  check("con la historia en borrador sigue en primera consulta", (await status()) === "pending_first_visit")

  const r = await action(a, VIEW, "confirmMedicalHistory", [H, P])
  check("confirmar la historia no da error", !r.error && r.status < 400, r.error ?? "")
  const h = (await one(`select status from medical_histories where id = $1`, [H])).status
  check("la historia queda confirmada", h === "active", h)
  check("el paciente pasa a activo", (await status()) === "active")

  const r2 = await action(a, VIEW, "confirmMedicalHistory", [H, P])
  check("confirmar dos veces avisa que ya fue confirmada", r2.error === "Esta historia ya fue confirmada", r2.error ?? "")
} finally {
  await cleanup()
  await resetTestAccounts(DOCTOR)
}
await finish()
