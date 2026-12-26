// Registro de lecturas: el doctor B, con acceso "ver" a un paciente del A, abre la
// ficha, una historia, la galería y pide un archivo. En audit_log quedan cuatro
// filas con su id, el paciente y solo ids en metadata. Recargar dentro de 10
// minutos no repite filas, y quien no tiene acceso no deja lectura.
import {
  DOCTOR, DOCTORA, action, check, finish, get, jar, loginWithNewTwoFactor, q, resetTestAccounts, userId, warmUp,
} from "./lib.mjs"

const NAME = "Paciente Lecturas E2E"
const A = await userId(DOCTOR), B = await userId(DOCTORA)
const one = async (sql, args) => (await q(sql, args))[0]
const READS = ["patient.viewed", "history.viewed", "patient_files.viewed", "attachment.opened"]

async function cleanup() {
  const ids = (await q(`select id from patients where full_name = $1`, [NAME])).map((r) => r.id)
  await q(`delete from audit_log where target_id = any($1::uuid[])`, [ids])
  await q(`delete from patients where id = any($1::uuid[])`, [ids])
}
await resetTestAccounts(DOCTOR, DOCTORA)
await cleanup()

const P = (await one(`insert into patients (full_name, created_by, current_doctor_id) values ($1, $2, $2) returning id`, [NAME, A])).id
const H = (await one(`insert into medical_histories (patient_id, doctor_id, status) values ($1, $2, 'active') returning id`, [P, A])).id
const ATT = (await one(`insert into attachments (medical_history_id, file_url, description) values ($1, $2, 'rx-lectura') returning id`, [H, `${A}/${P}/${H}/1_rx.png`])).id
const PAGES = { ficha: `/patients/${P}`, historia: `/patients/${P}/history/${H}`, archivos: `/patients/${P}/files` }
await warmUp(...Object.values(PAGES))

const b = (await loginWithNewTwoFactor(DOCTORA)).j
const reads = async () =>
  q(`select action, actor_id, metadata, ip from audit_log where target_id=$1 and action = any($2) order by created_at`, [P, READS])
const settle = () => new Promise((r) => setTimeout(r, 800)) // after() escribe después de responder

// Sin acceso no hay lectura (la página da 404 antes de anotar).
await get(b, PAGES.ficha)
await settle()
check("sin acceso: no queda lectura", (await reads()).length === 0)

await q(`insert into patient_access (patient_id, doctor_id, level, granted_by) values ($1, $2, 'view', $3)`, [P, B, A])
check("con acceso, la ficha abre", (await get(b, PAGES.ficha)).status === 200)
check("la historia abre", (await get(b, PAGES.historia)).status === 200)
check("la galería abre", (await get(b, PAGES.archivos)).status === 200)
const link = await action(b, PAGES.historia, "getAttachmentUrl", [ATT])
check("pide el link del archivo (pasa el permiso)", link.error !== "No autorizado", link.error)
await settle()

const rows = await reads()
check("quedan las cuatro lecturas", READS.every((a) => rows.some((r) => r.action === a)), rows.map((r) => r.action).join(", "))
check("todas con el id del B", rows.length > 0 && rows.every((r) => r.actor_id === B))
const hist = rows.find((r) => r.action === "history.viewed")
const att = rows.find((r) => r.action === "attachment.opened")
check("la historia guarda su id", hist?.metadata?.historyId === H)
check("el archivo guarda su id y el de la historia", att?.metadata?.attachmentId === ATT && att?.metadata?.historyId === H)
const allowed = new Set(["key", "historyId", "attachmentId"])
check("metadata solo tiene ids", rows.every((r) => Object.keys(r.metadata ?? {}).every((k) => allowed.has(k))), JSON.stringify(rows.map((r) => r.metadata)))
check("con la IP", rows.every((r) => typeof r.ip === "string" && r.ip.length > 0))

// Recargar dentro de 10 minutos no repite.
await get(b, PAGES.ficha)
await get(b, PAGES.historia)
await settle()
check("recargar no repite filas", (await reads()).length === rows.length, `${(await reads()).length} vs ${rows.length}`)

// Pasados 10 minutos, sí (se envejecen las filas en la base local).
await q(`update audit_log set created_at = now() - interval '11 minutes' where target_id=$1`, [P])
await get(b, PAGES.ficha)
await settle()
check("después de 10 minutos se anota de nuevo", (await reads()).filter((r) => r.action === "patient.viewed").length === 2)

// La consulta del admin (doc/consultas-auditoria.md) devuelve las filas.
const report = await q(
  `select a.created_at, p.full_name as doctor, a.action
     from audit_log a left join profiles p on p.id = a.actor_id
    where a.target_id = $1 and a.action = any($2) and a.created_at > now() - interval '90 days'
    order by a.created_at desc`,
  [P, READS]
)
check("la consulta del admin devuelve las lecturas", report.length === (await reads()).length && report.every((r) => r.doctor))

const anon = await get(jar(), PAGES.ficha)
check("sin sesión, la ficha manda al login", anon.location?.startsWith("/login"))

await cleanup()
await resetTestAccounts(DOCTOR, DOCTORA)
await finish()
