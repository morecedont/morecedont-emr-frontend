// Clínicas individuales: cada doctor registra las suyas y solo ve y usa las suyas.
// El doctor A y el B crean una clínica con el mismo nombre y cada uno queda con la
// propia. El B no encuentra la del A, no la ve en sus listas y no puede usarla en una
// cita, un paciente nuevo ni una historia. Después de un traspaso, la historia nueva
// del B no hereda la clínica del A. Cada intento se comprueba en la base.
import {
  DOCTOR, DOCTORA, action, check, finish, get, loginWithNewTwoFactor, q, resetTestAccounts, userId, warmUp,
} from "./lib.mjs"

const SAME = "Clínica Individual E2E"
const ONLY_A = "Clínica Solo del A E2E"
const PAT = "Paciente Clínicas E2E"
const A = await userId(DOCTOR), B = await userId(DOCTORA)
const one = async (sql, args) => (await q(sql, args))[0]
const count = async (sql, args) => (await one(sql, args)).n

async function cleanup() {
  const ids = (await q(`select id from patients where full_name like 'Paciente Clínicas E2E%'`)).map((r) => r.id)
  await q(`delete from appointments where patient_id = any($1::uuid[])`, [ids])
  await q(`delete from patient_transfers where patient_id = any($1::uuid[])`, [ids])
  await q(`delete from patients where id = any($1::uuid[])`, [ids])
  await q(`delete from clinics where name ilike '%E2E'`)
}
await resetTestAccounts(DOCTOR, DOCTORA)
await cleanup()

// La clínica que solo tiene el A existe antes de abrir las páginas (la lista de
// clínicas de Pacientes se cachea por doctor).
const CA_ONLY = (await one(`insert into clinics (name, created_by) values ($1, $2) returning id`, [ONLY_A, A])).id
await q(`insert into doctor_clinics (doctor_id, clinic_id) values ($1, $2)`, [A, CA_ONLY])
// Paciente del B con una historia suya, y uno que el A le traspasó (con historia del A).
const PB = (await one(`insert into patients (full_name, created_by, current_doctor_id) values ($1, $2, $2) returning id`, [PAT, B])).id
const HB = (await one(`insert into medical_histories (patient_id, doctor_id, status) values ($1, $2, 'active') returning id`, [PB, B])).id
const PT = (await one(`insert into patients (full_name, created_by, current_doctor_id) values ($1, $2, $3) returning id`, [PAT + " traspasado", A, B])).id
await q(`insert into medical_histories (patient_id, doctor_id, clinic_id, status) values ($1, $2, $3, 'active')`, [PT, A, CA_ONLY])

// Sin pacientes propios, Pacientes muestra el estado vacío y no dibuja los filtros.
await q(`insert into patients (full_name, created_by, current_doctor_id) values ($1, $2, $2)`, [PAT + " del A", A])

await warmUp("/login", "/configurar-2fa")
const a = (await loginWithNewTwoFactor(DOCTOR)).j
const b = (await loginWithNewTwoFactor(DOCTORA)).j
for (const page of ["/agenda", "/patients", "/patients/new", `/patients/${PB}`, `/patients/${PT}/history/new`]) await get(a, page)

async function run(j, page, name, args) {
  try {
    const r = await action(j, page, name, args)
    return { ...r, blocked: !!r.error || r.status >= 400 || /"success":false/.test(r.text) }
  } catch (err) {
    if (/No está compilada/.test(err.message)) return { blocked: true, error: "no expuesta", text: "" }
    throw err
  }
}

// ── 1. Crear: cada uno la suya, sin repetir nombres propios ───────────────────
let r = await run(a, "/agenda", "createClinic", [{ name: SAME, address: "Av. Principal, Caracas", phone: "+58 212 555 0101" }])
const CA = (await one(`select id from clinics where name = $1 and created_by = $2`, [SAME, A]))?.id
check("el A crea su clínica", !r.blocked && !!CA, r.error)
check("solo el A queda en doctor_clinics", (await count(`select count(*)::int n from doctor_clinics where clinic_id = $1 and doctor_id <> $2`, [CA, A])) === 0)
r = await run(a, "/agenda", "createClinic", [{ name: "  clínica   individual e2e " }])
check("el A no repite el nombre", r.error === "Ya tienes una clínica con ese nombre." && (await count(`select count(*)::int n from clinics where created_by = $1 and lower(name) = lower($2)`, [A, SAME])) === 1, r.error)
r = await run(a, "/agenda", "createClinic", [{ name: "ab" }])
check("nombre muy corto: no pasa", r.blocked && r.error?.includes("3 letras"), r.error)

r = await run(b, "/agenda", "searchClinics", ["Individual"])
check("el B no encuentra la clínica del A", !r.text.includes(CA) && !r.text.includes(ONLY_A), r.text.slice(-200))
r = await run(b, "/agenda", "searchClinics", [""])
check("sin texto, el B no ve clínicas de otros", !r.text.includes(CA) && !r.text.includes(CA_ONLY), r.text.slice(-200))

r = await run(b, "/agenda", "createClinic", [{ name: SAME }])
const CB = (await one(`select id from clinics where name = $1 and created_by = $2`, [SAME, B]))?.id
check("el B crea la suya con el mismo nombre (no se une a la del A)", !r.blocked && !!CB && CB !== CA && !r.text.includes(CA), r.error)
check("el B no quedó asociado a la del A", (await count(`select count(*)::int n from doctor_clinics where doctor_id = $1 and clinic_id = any($2::uuid[])`, [B, [CA, CA_ONLY]])) === 0)
r = await run(a, "/agenda", "searchClinics", ["Individual"])
check("el A tampoco ve la del B", r.text.includes(CA) && !r.text.includes(CB), r.text.slice(-200))

// ── 2. Listas: el filtro de Pacientes del B solo trae las suyas ───────────────
const listB = await get(b, "/patients")
// La fila del paciente traspasado puede mostrar el nombre de la clínica de la
// historia que creó el A: eso es historia. Lo que no puede salir es la opción.
// El filtro es el Select de Morecedont: cada opción es un role="option" con el
// nombre en un <span>, y la lista se renderiza en el servidor aunque esté cerrada.
const option = (name) => new RegExp(`role="option"[^>]*><span>${name}</span>`)
check("el filtro de Pacientes del B no trae la clínica del A", !option(ONLY_A).test(listB.html))
check("el filtro de Pacientes del A sí la trae", option(ONLY_A).test((await get(a, "/patients")).html))

// ── 3. Usar la clínica del A: no pasa ─────────────────────────────────────────
const when = new Date(Date.now() + 3 * 86400000).toISOString()
const appt = { patientId: PB, clinicId: CA, scheduledAt: when, durationMinutes: 30, treatmentType: "Control", notes: "", gcalSyncEnabled: false }
r = await run(b, "/agenda", "createAppointment", [appt])
check("cita del B en la clínica del A: no pasa", r.blocked && (await count(`select count(*)::int n from appointments where patient_id = $1`, [PB])) === 0, r.error)
r = await run(b, "/agenda", "createAppointment", [{ ...appt, clinicId: CB }])
check("control: cita del B en su clínica sí pasa", !r.blocked && (await count(`select count(*)::int n from appointments where patient_id = $1 and clinic_id = $2`, [PB, CB])) === 1, r.error)

// El alta ya no pide clínica ni crea la historia: el paciente queda del doctor de
// la sesión, en primera consulta y con su contacto de emergencia en la ficha.
const nuevo = { fullName: PAT + " nuevo", idNumber: "V-30.111.222", dateOfBirth: "", gender: "", bloodType: "", occupation: "", phone: "+584121234567", email: "", noEmail: true, address: "", emergencyName: "Contacto", emergencyRelation: "Madre", emergencyPhone: "+584141234567" }
r = await run(b, "/patients/new", "createPatient", [nuevo])
const created = await one(`select id, current_doctor_id, status, emergency_contact_relation from patients where full_name = $1`, [PAT + " nuevo"])
check("el B registra un paciente: queda suyo y en primera consulta", !r.blocked && created?.current_doctor_id === B && created?.status === "pending_first_visit" && created?.emergency_contact_relation === "Madre", r.error)
check("el alta no crea historia", (await count(`select count(*)::int n from medical_histories where patient_id = $1`, [created?.id])) === 0)
r = await run(b, "/patients/new", "createPatient", [{ ...nuevo, fullName: PAT + " repetido", idNumber: "v30111222" }])
check("cédula repetida del mismo doctor: no pasa", r.blocked && (await count(`select count(*)::int n from patients where full_name = $1`, [PAT + " repetido"])) === 0, r.error)

r = await run(b, `/patients/${PB}`, "updateLatestHistoryClinic", [PB, CA])
check("cambiar su historia a la clínica del A: no pasa", r.blocked && (await one(`select clinic_id from medical_histories where id = $1`, [HB])).clinic_id === null, r.error)
r = await run(b, `/patients/${PB}`, "updateLatestHistoryClinic", [PB, CB])
check("control: a su clínica sí pasa", !r.blocked && (await one(`select clinic_id from medical_histories where id = $1`, [HB])).clinic_id === CB, r.error)

// ── 4. Traspaso: la historia nueva no hereda la clínica del A ─────────────────
r = await run(b, `/patients/${PT}/history/new`, "startMedicalHistory", [PT])
const draft = await one(`select clinic_id from medical_histories where patient_id = $1 and doctor_id = $2 and status = 'draft'`, [PT, B])
check("historia nueva del B tras el traspaso: sin la clínica del A", !r.blocked && draft && draft.clinic_id === null, r.error ?? JSON.stringify(draft))
r = await run(b, `/patients/${PT}`, "updateLatestHistoryClinic", [PT, CB])
check("el B elige su clínica en su historia", !r.blocked, r.error)
check("la historia del A conserva su clínica", (await count(`select count(*)::int n from medical_histories where patient_id = $1 and doctor_id = $2 and clinic_id = $3`, [PT, A, CA_ONLY])) === 1)

// ── 4b. Traspaso: las citas futuras pasan con una clínica del doctor nuevo ─────
const PX = (await one(`insert into patients (full_name, created_by, current_doctor_id) values ($1, $2, $2) returning id`, [PAT + " con citas", A])).id
const future = (days) => new Date(Date.now() + days * 86400000).toISOString()
const AP_SAME = (await one(`insert into appointments (doctor_id, patient_id, clinic_id, scheduled_at) values ($1, $2, $3, $4) returning id`, [A, PX, CA, future(5)])).id
const AP_COPY = (await one(`insert into appointments (doctor_id, patient_id, clinic_id, scheduled_at) values ($1, $2, $3, $4) returning id`, [A, PX, CA_ONLY, future(6)])).id
r = await run(a, "/patients", "transferPatient", [PX, B, "Prueba de clínicas"])
check("el A traspasa al paciente con 2 citas futuras", !r.blocked && /"movedAppointments":2/.test(r.text ?? ""), r.error)
const apClinic = async (id) => one(`select a.doctor_id, c.id, c.name, c.created_by from appointments a join clinics c on c.id = a.clinic_id where a.id = $1`, [id])
const same = await apClinic(AP_SAME), copy = await apClinic(AP_COPY)
check("cita en una clínica con el mismo nombre que una del B: pasa a la del B", same.doctor_id === B && same.id === CB, JSON.stringify(same))
check("cita en una clínica que el B no tiene: pasa a una copia del B", copy.doctor_id === B && copy.created_by === B && copy.name === ONLY_A && copy.id !== CA_ONLY, JSON.stringify(copy))
check("la copia queda en las clínicas del B, sin tocar la del A", (await count(`select count(*)::int n from clinics where name = $1`, [ONLY_A])) === 2 && (await count(`select count(*)::int n from doctor_clinics where doctor_id = $1 and clinic_id = $2`, [B, copy.id])) === 1)

// ── 5. "Unirme" ya no existe ──────────────────────────────────────────────────
r = await run(b, "/agenda", "associateClinic", [CA])
check("associateClinic ya no existe", r.blocked && (await count(`select count(*)::int n from doctor_clinics where doctor_id = $1 and clinic_id = $2`, [B, CA])) === 0, r.error)

await cleanup()
await resetTestAccounts(DOCTOR, DOCTORA)
await finish()
