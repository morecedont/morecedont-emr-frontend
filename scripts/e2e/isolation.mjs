// Aislamiento entre doctores: el doctor B no ve ni cambia nada de un paciente del A
// (ficha, historias, archivos, citas y pagos), y después de una transferencia el
// acceso pasa al doctor nuevo. Cada intento se comprueba en la respuesta y, sobre
// todo, en la base: que no haya cambiado nada.
import {
  DOCTOR, DOCTORA, action, check, finish, get, loginWithNewTwoFactor, q, resetTestAccounts, userId,
} from "./lib.mjs"

const NAME = "Paciente Aislamiento E2E"
const A = await userId(DOCTOR), B = await userId(DOCTORA)

async function cleanup() {
  const ids = (await q(`select id from patients where full_name like 'Paciente Aislamiento E2E%'`)).map((r) => r.id)
  await q(`delete from appointments where patient_id = any($1::uuid[])`, [ids])
  await q(`delete from patient_transfers where patient_id = any($1::uuid[])`, [ids])
  await q(`delete from patients where id = any($1::uuid[])`, [ids])
  await q(`delete from clinics where name = 'Clínica Aislamiento E2E'`)
}
await resetTestAccounts(DOCTOR, DOCTORA)
await cleanup()

// ── Datos del doctor A ────────────────────────────────────────────────────────
const one = async (sql, args) => (await q(sql, args))[0]
const P = (await one(`insert into patients (full_name, created_by, current_doctor_id, occupation) values ($1, $2, $2, 'Docente') returning id`, [NAME, A])).id
const H = (await one(`insert into medical_histories (patient_id, doctor_id, status) values ($1, $2, 'active') returning id`, [P, A])).id
const H2 = (await one(`insert into medical_histories (patient_id, doctor_id, status) values ($1, $2, 'draft') returning id`, [P, A])).id
await q(`insert into treatment_items (medical_history_id, item_number, description, created_by) values ($1, 1, 'Limpieza', $2)`, [H, A])
const ATT = (await one(`insert into attachments (medical_history_id, file_url) values ($1, $2) returning id`, [H, `${A}/${P}/${H}/1_rx.png`])).id
const C = (await one(`insert into clinics (name, created_by) values ('Clínica Aislamiento E2E', $1) returning id`, [A])).id
await q(`insert into doctor_clinics (doctor_id, clinic_id) values ($1, $3), ($2, $3)`, [A, B, C])
const AP = (await one(`insert into appointments (doctor_id, patient_id, clinic_id, scheduled_at) values ($1, $2, $3, now() + interval '1 day') returning id`, [A, P, C])).id
// Con la transferencia pasan al B solo las citas futuras que siguen en pie (AP y
// AP_SYNCED); la pasada y la cancelada se quedan con el A.
const AP_SYNCED = (await one(`insert into appointments (doctor_id, patient_id, clinic_id, scheduled_at, status, gcal_event_id, gcal_sync_status) values ($1, $2, $3, now() + interval '3 days', 'confirmed', 'evento-del-a', 'synced') returning id`, [A, P, C])).id
const AP_PAST = (await one(`insert into appointments (doctor_id, patient_id, clinic_id, scheduled_at, status) values ($1, $2, $3, now() - interval '2 days', 'completed') returning id`, [A, P, C])).id
const AP_CANCELLED = (await one(`insert into appointments (doctor_id, patient_id, clinic_id, scheduled_at, status) values ($1, $2, $3, now() + interval '2 days', 'cancelled') returning id`, [A, P, C])).id

const a = (await loginWithNewTwoFactor(DOCTOR)).j
const b = (await loginWithNewTwoFactor(DOCTORA)).j

const PAGES = {
  ficha: `/patients/${P}`,
  editar: `/patients/${P}/edit`,
  archivos: `/patients/${P}/files`,
  historia: `/patients/${P}/history/${H}`,
  editarHistoria: `/patients/${P}/history/${H}/edit`,
  nuevaHistoria: `/patients/${P}/history/new`,
}
// Compila las páginas (y sus actions) abriéndolas con el doctor A.
for (const page of ["/patients", "/patients/new", "/agenda", "/dashboard", ...Object.values(PAGES)]) await get(a, page)

// Una action "no pasa" si responde con error o si Next no la deja correr desde esa
// página. Lo que decide es la base, que se revisa aparte.
async function run(j, page, name, args) {
  try {
    const r = await action(j, page, name, args)
    return { ...r, blocked: !!r.error || r.status >= 400 || /"success":false/.test(r.text) }
  } catch (err) {
    if (/No está compilada/.test(err.message)) return { blocked: true, error: "no expuesta" }
    throw err
  }
}
const count = async (sql, args) => (await one(sql, args)).n

// ── 1. Páginas ────────────────────────────────────────────────────────────────
// Con loading.tsx la respuesta ya empezó cuando la página llama a notFound(), así
// que el status queda en 200: el 404 llega como marca dentro del HTML.
const NOT_FOUND = "NEXT_HTTP_ERROR_FALLBACK;404"
const allowed = (r) => r.status === 200 && !r.html.includes(NOT_FOUND)
const denied = (r) => (r.status === 404 || r.html.includes(NOT_FOUND)) && !r.html.includes(NAME)
for (const [label, page] of Object.entries(PAGES)) {
  const ra = await get(a, page), rb = await get(b, page)
  check(`página ${label}: el doctor A entra`, allowed(ra), String(ra.status))
  check(`página ${label}: el doctor B no`, denied(rb), `${rb.status} ${rb.location ?? ""}`)
}
const listA = await get(a, "/patients"), listB = await get(b, "/patients")
check("listado: el A ve al paciente", listA.html.includes(NAME))
check("listado: el B no lo ve", listB.status === 200 && !listB.html.includes(NAME))
for (const page of ["/dashboard", "/agenda"]) {
  const r = await get(b, page)
  check(`${page}: el B no ve al paciente`, r.status === 200 && !r.html.includes(NAME))
}
const search = await run(b, "/agenda", "searchPatientsForAppointment", ["Aislamiento"])
check("buscador de la agenda: el B no lo encuentra", !search.text?.includes(NAME))

// ── 2. Acciones del doctor B sobre datos del A ───────────────────────────────
const patientData = {
  fullName: "Paciente Aislamiento E2E (cambiado por B)", idNumber: "", dateOfBirth: "", gender: "",
  bloodType: "", occupation: "Cambiado por B", phone: "+584121234567", email: "", noEmail: true, address: "",
  emergencyName: "", emergencyRelation: "", emergencyPhone: "",
}
let r = await run(b, PAGES.editar, "updatePatient", [P, patientData])
check("editar la ficha: no pasa", r.blocked, r.error)
check("editar la ficha: la base no cambió", (await one(`select full_name, occupation from patients where id=$1`, [P])).occupation === "Docente")

r = await run(b, "/patients", "transferPatient", [P, B, "prueba"])
check("transferírselo a sí mismo: no pasa", r.blocked, r.error)
check("transferir: sigue siendo del A", (await one(`select current_doctor_id from patients where id=$1`, [P])).current_doctor_id === A)

const histories = () => count(`select count(*)::int n from medical_histories where patient_id=$1`, [P])
const before = await histories()
r = await run(b, PAGES.nuevaHistoria, "createMedicalHistory", [P, null, "USD"])
check("crear una historia: no pasa", r.blocked && (await histories()) === before, r.error)

r = await run(b, PAGES.ficha, "updateLatestHistoryClinic", [P, C])
check("cambiar la clínica de la historia: no pasa", r.blocked && (await one(`select clinic_id from medical_histories where id=$1`, [H])).clinic_id === null, r.error)

for (const [name, args] of [
  ["saveMedicalBackground", [H, {}]],
  ["saveDentalExam", [H, {}, []]],
  ["saveEndodontics", [H, {}, [], []]],
  ["saveTreatmentPlan", [H, [], []]],
]) {
  r = await run(b, "/patients/new", name, args)
  check(`${name}: no pasa`, r.blocked, r.error)
}
check("las secciones de la historia no cambiaron",
  (await count(`select count(*)::int n from treatment_items where medical_history_id=$1`, [H])) === 1 &&
  (await count(`select count(*)::int n from medical_backgrounds where medical_history_id=$1`, [H])) === 0 &&
  (await count(`select count(*)::int n from dental_exams where medical_history_id=$1`, [H])) === 0 &&
  (await count(`select count(*)::int n from endodontics where medical_history_id=$1`, [H])) === 0)

r = await run(b, PAGES.historia, "confirmMedicalHistory", [H2, P])
check("confirmar el borrador: no pasa", r.blocked && (await one(`select status from medical_histories where id=$1`, [H2])).status === "draft", r.error)
r = await run(b, PAGES.historia, "discardDraftHistory", [H2, P])
check("descartar el borrador: no pasa", r.blocked && (await count(`select count(*)::int n from medical_histories where id=$1`, [H2])) === 1, r.error)
// Borrador viejo y vacío del A: cleanupOrphanedDrafts lo borraría si dejara pasar
// a otro doctor. Se crea recién aquí porque la ficha del A lo limpia al abrirse.
const H3 = (await one(`insert into medical_histories (patient_id, doctor_id, status, created_at) values ($1, $2, 'draft', now() - interval '2 hours') returning id`, [P, A])).id
await run(b, PAGES.ficha, "cleanupOrphanedDrafts", [P])
check("limpiar borradores: no borra los del A", (await count(`select count(*)::int n from medical_histories where id=$1`, [H3])) === 1)

const payments = () => count(`select count(*)::int n from treatment_payments where medical_history_id=$1`, [H])
const payment = { date: "2026-12-01", toothUnit: "", clinicalActivity: "Limpieza", cost: 10, payment: 5 }
r = await run(b, PAGES.historia, "addPayment", [H, payment])
check("registrar un pago: no pasa", r.blocked && (await payments()) === 0, r.error)

r = await run(b, PAGES.historia, "getAttachmentsWithUrls", [H])
check("listar los archivos de la historia: no pasa", r.blocked && !r.text?.includes("1_rx.png"), r.error)
r = await run(b, PAGES.archivos, "getPatientAttachmentsWithUrls", [P])
check("listar los archivos del paciente: no pasa", r.blocked && !r.text?.includes("1_rx.png"), r.error)
r = await run(b, PAGES.archivos, "deleteAttachment", [ATT, P])
check("borrar un archivo: no pasa", r.blocked && (await count(`select count(*)::int n from attachments where id=$1`, [ATT])) === 1, r.error)

const when = new Date(Date.now() + 2 * 86400000).toISOString()
const appt = { patientId: P, clinicId: C, scheduledAt: when, durationMinutes: 30, treatmentType: "Control", notes: "", gcalSyncEnabled: false }
r = await run(b, "/agenda", "createAppointment", [appt])
check("agendar al paciente del A: no pasa", r.blocked && (await count(`select count(*)::int n from appointments where patient_id=$1`, [P])) === 4, r.error)
r = await run(b, "/agenda", "updateAppointment", [{ ...appt, id: AP }])
check("editar la cita del A: no pasa", r.blocked && (await one(`select doctor_id from appointments where id=$1`, [AP])).doctor_id === A, r.error)
r = await run(b, "/agenda", "cancelAppointment", [AP])
check("cancelar la cita del A: no pasa", r.blocked && (await one(`select status from appointments where id=$1`, [AP])).status !== "cancelled", r.error)
r = await run(b, "/agenda", "deleteAppointment", [AP])
check("borrar la cita del A: no pasa", r.blocked && (await count(`select count(*)::int n from appointments where id=$1`, [AP])) === 1, r.error)

// Control: el A sí puede (si no, las pruebas de arriba no dirían nada).
r = await run(a, PAGES.editar, "updatePatient", [P, { ...patientData, fullName: NAME, occupation: "Docente jubilada" }])
check("control: el A sí edita la ficha", !r.blocked && (await one(`select occupation from patients where id=$1`, [P])).occupation === "Docente jubilada", r.error)

// ── 3. Transferencia del A al B ──────────────────────────────────────────────
r = await run(b, "/patients", "getTransferPreview", [P])
check("antes: el B no puede ver las citas que pasarían", r.blocked && !/futureAppointments/.test(r.text ?? ""), r.error)
r = await run(a, "/patients", "getTransferPreview", [P])
check("antes: el A ve que pasan 2 citas futuras", /"futureAppointments":2/.test(r.text ?? ""), (r.text ?? r.error ?? "").slice(-200))

r = await run(a, "/patients", "transferPatient", [P, B, "Prueba de aislamiento"])
check("el A transfiere al paciente al B", !r.blocked && (await one(`select current_doctor_id from patients where id=$1`, [P])).current_doctor_id === B, r.error)
check("la respuesta dice que pasaron 2 citas", /"movedAppointments":2/.test(r.text ?? ""), (r.text ?? "").slice(-200))

const owner = async (id) => (await one(`select doctor_id, gcal_event_id, gcal_sync_status from appointments where id=$1`, [id]))
const moved = [await owner(AP), await owner(AP_SYNCED)]
check("citas futuras: pasan al B", moved.every((x) => x.doctor_id === B), JSON.stringify(moved))
check("citas futuras: sin el evento del calendario del A, pendientes de sincronizar", moved.every((x) => x.gcal_event_id === null && x.gcal_sync_status === "pending"), JSON.stringify(moved))
check("cita pasada y cita cancelada: se quedan con el A", (await owner(AP_PAST)).doctor_id === A && (await owner(AP_CANCELLED)).doctor_id === A)
// La agenda muestra un mes: el de la cita AP (mañana puede ser el mes que viene).
const apMonth = (await one(`select to_char(scheduled_at, 'YYYY-MM') m from appointments where id=$1`, [AP])).m
check("después: el B ve la cita en su agenda", (await get(b, `/agenda?month=${apMonth}`)).html.includes(NAME))

check("después: el B entra a la ficha", allowed(await get(b, PAGES.ficha)))
check("después: el B entra a la historia", allowed(await get(b, PAGES.historia)))
// El A entra a la ficha solo por la historia que creó: ve esa, en modo lectura, y
// nada de lo que agregue el B.
const H4 = (await one(`insert into medical_histories (patient_id, doctor_id, status) values ($1, $2, 'active') returning id`, [P, B])).id
await q(`insert into treatment_items (medical_history_id, item_number, description, created_by) values ($1, 1, 'Tratamiento nuevo del B', $2)`, [H4, B])
await q(`insert into attachments (medical_history_id, file_url, description) values ($1, $2, 'radiografia-del-B')`, [H4, `${B}/${P}/${H4}/2_rx-del-b.png`])
const fichaA = await get(a, PAGES.ficha)
check("después: el A entra a la ficha", allowed(fichaA))
const leaks = {
  historiaDelB: fichaA.html.includes(H4),
  tratamientoDelB: fichaA.html.includes("Tratamiento nuevo del B"),
  archivoDelB: fichaA.html.includes("radiografia-del-B"),
  botonEditar: fichaA.html.includes(`/patients/${P}/edit`),
  botonNuevaHistoria: fichaA.html.includes(`/patients/${P}/history/new`),
}
check("después: el A ve su historia en la ficha", fichaA.html.includes(H))
check("después: el A no ve lo que agregó el B", !leaks.historiaDelB && !leaks.tratamientoDelB && !leaks.archivoDelB, JSON.stringify(leaks))
check("después: la ficha del A no ofrece editar ni crear", !leaks.botonEditar && !leaks.botonNuevaHistoria, JSON.stringify(leaks))
check("después: la ficha le explica por qué", fichaA.html.includes("lo atiende otro doctor"))
const fichaB = await get(b, PAGES.ficha)
check("después: el B ve todas las historias, los archivos y puede editar", fichaB.html.includes(H) && fichaB.html.includes(H4) && fichaB.html.includes("radiografia-del-B") && fichaB.html.includes(`/patients/${P}/edit`))
// El archivo que subió el A sigue en la carpeta del A. Las actions de archivos se lo
// tienen que dar al B igual: el acceso va por el paciente, no por la carpeta (en
// local no hay Storage, así que la URL firmada no se puede comprobar aquí).
const fileOfA = `${A}/${P}/${H}/1_rx.png`
r = await run(b, PAGES.archivos, "getPatientAttachmentsWithUrls", [P])
check("después: la galería del B trae el archivo que subió el A", !r.blocked && r.text.includes(fileOfA), r.error)
r = await run(b, PAGES.historia, "getAttachmentsWithUrls", [H])
check("después: la pestaña Archivos del B trae el archivo que subió el A", !r.blocked && r.text.includes(fileOfA), r.error)
check("después: el A ya no edita la ficha", denied(await get(a, PAGES.editar)))
check("después: el A todavía lee la historia que creó", allowed(await get(a, PAGES.historia)))
check("después: el A no ve al paciente en su listado", !(await get(a, "/patients")).html.includes(NAME))

r = await run(a, PAGES.editar, "updatePatient", [P, { ...patientData, fullName: NAME }])
check("después: el A ya no puede editar la ficha", r.blocked && (await one(`select occupation from patients where id=$1`, [P])).occupation === "Docente jubilada", r.error)
r = await run(a, "/patients/new", "saveTreatmentPlan", [H, [], []])
check("después: el A ya no edita la historia", r.blocked && (await count(`select count(*)::int n from treatment_items where medical_history_id=$1`, [H])) === 1, r.error)
r = await run(a, PAGES.archivos, "deleteAttachment", [ATT, P])
check("después: el A ya no borra archivos", r.blocked && (await count(`select count(*)::int n from attachments where id=$1`, [ATT])) === 1, r.error)
r = await run(a, "/patients", "transferPatient", [P, A, "devolver"])
check("después: el A no puede devolvérselo", r.blocked && (await one(`select current_doctor_id from patients where id=$1`, [P])).current_doctor_id === B, r.error)
r = await run(b, PAGES.editar, "updatePatient", [P, { ...patientData, fullName: NAME, occupation: "Editado por B" }])
check("después: el B sí edita la ficha", !r.blocked, r.error)

// La historia que creó el A, ahora en lectura: sin controles de edición, y el
// editor lo devuelve a la vista de lectura.
const historiaA = await get(a, PAGES.historia)
check("después: la historia del A no ofrece editar", allowed(historiaA) && !historiaA.html.includes(`${PAGES.historia}/edit`) && !historiaA.html.includes("Agregar pago"))
check("después: la historia le explica al A por qué", historiaA.html.includes("Puedes leer esta historia, pero no editarla"))
const editorA = await get(a, PAGES.editarHistoria)
check("después: el editor manda al A a la vista de lectura", (editorA.location === PAGES.historia || editorA.html.includes("NEXT_REDIRECT")) && !editorA.html.includes("Los cambios se guardan por paso"), editorA.location ?? editorA.status)
const historiaB = await get(b, PAGES.historia)
check("después: el B sí ve los controles de edición", historiaB.html.includes(`${PAGES.historia}/edit`))

// Borradores del A después del traspaso: el A ya no los confirma, ni los descarta
// ni se los limpia; el doctor actual sí decide.
r = await run(a, PAGES.historia, "confirmMedicalHistory", [H2, P])
check("después: el A no confirma su borrador", r.blocked && (await one(`select status from medical_histories where id=$1`, [H2])).status === "draft", r.error)
r = await run(a, PAGES.historia, "discardDraftHistory", [H2, P])
check("después: el A no descarta su borrador", r.blocked && (await count(`select count(*)::int n from medical_histories where id=$1`, [H2])) === 1, r.error)
const H5 = (await one(`insert into medical_histories (patient_id, doctor_id, status, created_at) values ($1, $2, 'draft', now() - interval '2 hours') returning id`, [P, A])).id
await run(a, PAGES.ficha, "cleanupOrphanedDrafts", [P])
check("después: limpiar borradores del A no toca el paciente del B", (await count(`select count(*)::int n from medical_histories where id=$1`, [H5])) === 1)
r = await run(b, PAGES.historia, "confirmMedicalHistory", [H2, P])
check("después: el B sí confirma el borrador", !r.blocked && (await one(`select status from medical_histories where id=$1`, [H2])).status === "active", r.error)

// Pagos después de la transferencia: cobra el doctor actual.
const payA = await run(a, PAGES.historia, "addPayment", [H, payment])
const afterA = await payments()
const payB = await run(b, PAGES.historia, "addPayment", [H, payment])
const afterB = await payments()
check("después: el A ya no registra pagos", payA.blocked && afterA === 0, payA.error)
check("después: el B sí registra pagos", !payB.blocked && afterB === 1, payB.error)

await cleanup()
await resetTestAccounts(DOCTOR, DOCTORA)
await q(`delete from audit_log where target_id = any($1::uuid[]) or actor_id = any($1::uuid[])`, [[A, B]])
await finish()
