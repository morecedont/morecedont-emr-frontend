// Acceso compartido a un paciente (patient_access). El doctor A atiende al paciente
// y le da al B acceso "ver" y después "ver y editar"; al final se lo quita. Además:
// el B nunca administra el paciente (ficha, traspaso, accesos, borradores, archivos),
// nunca ve ni cambia precios (costos del plan, pagos, presupuesto) y al traspasar se
// borran los accesos. Cada intento se comprueba en la base.
import {
  DOCTOR, DOCTORA, PENDING, action, check, finish, get, loginWithNewTwoFactor, q, resetTestAccounts, userId,
} from "./lib.mjs"

const NAME = "Paciente Acceso E2E"
const A = await userId(DOCTOR), B = await userId(DOCTORA), PEND = await userId(PENDING)
const one = async (sql, args) => (await q(sql, args))[0]
const count = async (sql, args) => (await one(sql, args)).n

async function cleanup() {
  const ids = (await q(`select id from patients where full_name like 'Paciente Acceso E2E%'`)).map((r) => r.id)
  await q(`delete from patient_transfers where patient_id = any($1::uuid[])`, [ids])
  await q(`delete from patients where id = any($1::uuid[])`, [ids])
  await q(`delete from audit_log where action like 'patient_access.%' and (actor_id = any($1::uuid[]) or target_id = any($1::uuid[]))`, [[A, B]])
}
await resetTestAccounts(DOCTOR, DOCTORA)
await cleanup()

const P = (await one(`insert into patients (full_name, created_by, current_doctor_id, occupation) values ($1, $2, $2, 'Docente') returning id`, [NAME, A])).id
const H = (await one(`insert into medical_histories (patient_id, doctor_id, status) values ($1, $2, 'active') returning id`, [P, A])).id
const DRAFT = (await one(`insert into medical_histories (patient_id, doctor_id, status) values ($1, $2, 'draft') returning id`, [P, A])).id
// Costo con un valor fácil de buscar en el HTML: no le tiene que llegar al B.
const PRICE = "987.65"
await q(`insert into treatment_items (medical_history_id, item_number, description, cost) values ($1, 1, 'Limpieza', $2)`, [H, PRICE])
const ATT = (await one(`insert into attachments (medical_history_id, file_url, description) values ($1, $2, 'rx-acceso') returning id`, [H, `${A}/${P}/${H}/1_rx.png`])).id

const a = (await loginWithNewTwoFactor(DOCTOR)).j
const b = (await loginWithNewTwoFactor(DOCTORA)).j

const PAGES = {
  ficha: `/patients/${P}`,
  editar: `/patients/${P}/edit`,
  archivos: `/patients/${P}/files`,
  historia: `/patients/${P}/history/${H}`,
  editarHistoria: `/patients/${P}/history/${H}/edit`,
}
for (const page of ["/patients", "/patients/new", ...Object.values(PAGES)]) await get(a, page)

const NOT_FOUND = "NEXT_HTTP_ERROR_FALLBACK;404"
const allowed = (r) => r.status === 200 && !r.html.includes(NOT_FOUND)
const denied = (r) => (r.status === 404 || r.html.includes(NOT_FOUND)) && !r.html.includes(NAME)
async function run(j, page, name, args) {
  try {
    const r = await action(j, page, name, args)
    return { ...r, blocked: !!r.error || r.status >= 400 || /"success":false/.test(r.text) }
  } catch (err) {
    if (/No está compilada/.test(err.message)) return { blocked: true, error: "no expuesta", text: "" }
    throw err
  }
}
const level = async () => (await one(`select level from patient_access where patient_id=$1 and doctor_id=$2`, [P, B]))?.level ?? null
const audits = (action) => count(`select count(*)::int n from audit_log where action=$1 and actor_id=$2 and target_id=$3`, [action, A, B])
const items = () => count(`select count(*)::int n from treatment_items where medical_history_id=$1`, [H])
const payments = () => count(`select count(*)::int n from treatment_payments where medical_history_id=$1`, [H])
const payment = { date: "2026-12-01", toothUnit: "", clinicalActivity: "Control", cost: 10, payment: 5 }

// ── 0. Presupuesto del dueño ──────────────────────────────────────────────────
let r = await run(a, PAGES.historia, "getBudget", [H])
check("el A descarga el presupuesto con sus ítems", !r.blocked && r.text.includes("Limpieza") && r.text.includes(NAME), r.error)
check("el A ve el costo del plan en la historia", (await get(a, PAGES.historia)).html.includes(PRICE))

// ── 1. Sin acceso ─────────────────────────────────────────────────────────────
check("sin acceso: el B no entra a la ficha", denied(await get(b, PAGES.ficha)))
r = await run(b, PAGES.historia, "getBudget", [H])
check("sin acceso: el B no descarga el presupuesto", r.error === "No autorizado" && !r.text.includes("Limpieza"), r.error)
r = await run(b, PAGES.ficha, "grantPatientAccess", [P, B, "edit"])
check("sin acceso: el B no puede darse acceso", r.blocked && (await level()) === null, r.error)
r = await run(a, PAGES.ficha, "grantPatientAccess", [P, PEND, "view"])
check("no se le da acceso a un doctor que no está activo", r.blocked && (await count(`select count(*)::int n from patient_access where patient_id=$1`, [P])) === 0, r.error)
r = await run(a, PAGES.ficha, "grantPatientAccess", [P, B, "owner"])
check("solo existen los niveles ver y editar", r.blocked && (await level()) === null, r.error)

// ── 2. Acceso "ver" ───────────────────────────────────────────────────────────
r = await run(a, PAGES.ficha, "grantPatientAccess", [P, B, "view"])
check("el A le da al B acceso para ver", !r.blocked && (await level()) === "view", r.error)
check("queda en el registro de auditoría", (await audits("patient_access.granted")) === 1)
const fichaA = await get(a, PAGES.ficha)
check("la ficha del A muestra el acceso compartido", fichaA.html.includes("Acceso compartido") && fichaA.html.includes("Doctora A Local"))

const fichaB = await get(b, PAGES.ficha)
check("ver: el B entra a la ficha y ve la historia", allowed(fichaB) && fichaB.html.includes(H))
check("ver: la ficha le explica quién se lo compartió", fichaB.html.includes("te dio acceso para") && fichaB.html.includes("sin editarlas"))
check("ver: la ficha del B no ofrece editar, compartir ni crear historias", !fichaB.html.includes(PAGES.editar) && !fichaB.html.includes("Acceso compartido") && !fichaB.html.includes(`/patients/${P}/history/new`))
const historiaB = await get(b, PAGES.historia)
check("ver: el B lee la historia sin controles de edición", allowed(historiaB) && !historiaB.html.includes(PAGES.editarHistoria) && !historiaB.html.includes("Agregar pago"))
check("ver: el B entra a los archivos", allowed(await get(b, PAGES.archivos)))
const editorB = await get(b, PAGES.editarHistoria)
check("ver: el editor manda al B a la lectura", editorB.location === PAGES.historia || editorB.html.includes("NEXT_REDIRECT"), editorB.location ?? editorB.status)
check("ver: el paciente aparece en Compartidos conmigo", (await get(b, "/patients?view=shared")).html.includes(NAME))
check("ver: no aparece en Mis pacientes del B", !(await get(b, "/patients")).html.includes(NAME))

r = await run(b, PAGES.historia, "saveTreatmentPlan", [H, [{ itemNumber: 1, description: "Cambio del B", cost: 1 }], []])
check("ver: el B no edita la historia", r.blocked && (await items()) === 1, r.error)
r = await run(b, PAGES.historia, "addPayment", [H, payment])
check("ver: el B no registra pagos", r.blocked && (await payments()) === 0, r.error)
r = await run(b, PAGES.historia, "createAttachmentUpload", [{ medicalHistoryId: H, fileName: "rx.png", fileType: "image/png", fileSize: 1000 }])
check("ver: el B no sube archivos", r.error === "No autorizado", r.error)
r = await run(b, PAGES.historia, "getBudget", [H])
check("ver: el B no descarga el presupuesto", r.error === "No autorizado" && !r.text.includes("Limpieza"), r.error)
check("ver: el B ve el tratamiento pero no su costo", historiaB.html.includes("Limpieza") && !historiaB.html.includes(PRICE))
check("ver: la historia del B no muestra el botón del presupuesto", !historiaB.html.includes("Descargar presupuesto"))

// ── 3. Acceso "ver y editar" ──────────────────────────────────────────────────
r = await run(a, PAGES.ficha, "grantPatientAccess", [P, B, "edit"])
check("el A cambia el acceso del B a ver y editar", !r.blocked && (await level()) === "edit", r.error)
check("el cambio queda en el registro de auditoría", (await audits("patient_access.changed")) === 1)
const historiaB2 = await get(b, PAGES.historia)
check("editar: el B ve los controles de edición", historiaB2.html.includes(PAGES.editarHistoria))
check("editar: el B entra al editor", allowed(await get(b, PAGES.editarHistoria)))
const backgroundOf = async (historyId) => (await one(`select allergy_notes from medical_backgrounds where medical_history_id=$1`, [historyId]))?.allergy_notes ?? null
r = await run(b, PAGES.historia, "saveMedicalBackground", [H, { allergy_notes: "Anotado por B" }])
check("editar: el B edita la historia (antecedentes)", !r.blocked && (await backgroundOf(H)) === "Anotado por B", r.error)
r = await run(b, PAGES.historia, "saveTreatmentPlan", [H, [{ itemNumber: 1, description: "Limpieza", cost: 1 }, { itemNumber: 2, description: "Agregado por B", cost: 2 }], []])
check("editar: el B no cambia el plan con sus costos", r.blocked && (await items()) === 1 && (await one(`select cost::text c from treatment_items where medical_history_id=$1`, [H])).c === PRICE, r.error)
r = await run(b, PAGES.historia, "addPayment", [H, payment])
check("editar: el B no registra pagos (los pagos no se comparten)", r.blocked && (await payments()) === 0, r.error)
check("editar: el B no ve el costo ni la sección de pagos", historiaB2.html.includes("Limpieza") && !historiaB2.html.includes(PRICE) && !historiaB2.html.includes("Historial de pagos"))
const editorB2 = await get(b, PAGES.editarHistoria)
check("editar: el editor del B no trae el paso del plan ni montos", allowed(editorB2) && !editorB2.html.includes(PRICE) && !editorB2.html.includes("Ir al paso 4"))
r = await run(a, PAGES.historia, "addPayment", [H, payment])
check("el A (dueño) sí registra pagos", !r.blocked && (await payments()) === 1, r.error)
r = await run(b, PAGES.historia, "createAttachmentUpload", [{ medicalHistoryId: H, fileName: "rx.png", fileType: "image/png", fileSize: 1000 }])
check("editar: el B pasa el permiso para subir archivos", r.error !== "No autorizado", r.error)
r = await run(b, PAGES.historia, "getBudget", [H])
check("editar: el B tampoco descarga el presupuesto (los precios no se comparten)", r.error === "No autorizado" && !r.text.includes("Limpieza"), r.error)
check("editar: la historia del B no muestra el botón del presupuesto", !historiaB2.html.includes("Descargar presupuesto"))

// Lo que nunca hace quien tiene acceso compartido.
const patientData = { fullName: `${NAME} (B)`, idNumber: "", dateOfBirth: "", gender: "", bloodType: "", occupation: "Cambiado por B", phone: "", email: "", noEmail: true, address: "" }
r = await run(b, PAGES.editar, "updatePatient", [P, patientData])
check("editar: el B no edita la ficha", r.blocked && (await one(`select occupation from patients where id=$1`, [P])).occupation === "Docente", r.error)
r = await run(b, "/patients", "transferPatient", [P, B, "me lo paso"])
check("editar: el B no traspasa al paciente", r.blocked && (await one(`select current_doctor_id from patients where id=$1`, [P])).current_doctor_id === A, r.error)
r = await run(b, PAGES.ficha, "revokePatientAccess", [P, B])
check("editar: el B no toca los accesos", r.blocked && (await level()) === "edit", r.error)
r = await run(b, PAGES.archivos, "deleteAttachment", [ATT, P])
check("editar: el B no borra archivos", r.blocked && (await count(`select count(*)::int n from attachments where id=$1`, [ATT])) === 1, r.error)
r = await run(b, PAGES.historia, "discardDraftHistory", [DRAFT, P])
check("editar: el B no descarta borradores", r.blocked && (await count(`select count(*)::int n from medical_histories where id=$1`, [DRAFT])) === 1, r.error)
r = await run(b, "/patients/new", "createMedicalHistory", [P, null, "USD"])
check("editar: el B no crea historias", r.blocked && (await count(`select count(*)::int n from medical_histories where patient_id=$1`, [P])) === 2, r.error)

// ── 4. Quitar el acceso ───────────────────────────────────────────────────────
r = await run(a, PAGES.ficha, "revokePatientAccess", [P, B])
check("el A le quita el acceso al B", !r.blocked && (await level()) === null, r.error)
check("quitarlo queda en el registro de auditoría", (await audits("patient_access.revoked")) === 1)
check("sin acceso otra vez: el B no entra a la ficha", denied(await get(b, PAGES.ficha)))
check("sin acceso otra vez: no aparece en Compartidos conmigo", !(await get(b, "/patients?view=shared")).html.includes(NAME))
r = await run(b, PAGES.historia, "addPayment", [H, payment])
check("sin acceso otra vez: el B no registra pagos", r.blocked && (await payments()) === 1, r.error)

// ── 5. Traspaso: los accesos se borran ────────────────────────────────────────
await run(a, PAGES.ficha, "grantPatientAccess", [P, B, "view"])
r = await run(a, "/patients", "transferPatient", [P, B, "traspaso con acceso"])
check("al traspasar, el paciente queda sin accesos compartidos", !r.blocked && (await count(`select count(*)::int n from patient_access where patient_id=$1`, [P])) === 0, r.error)

await cleanup()
await resetTestAccounts(DOCTOR, DOCTORA)
await finish()
