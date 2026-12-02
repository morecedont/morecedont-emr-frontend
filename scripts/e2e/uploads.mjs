// Subida de archivos: los controles del servidor antes de firmar la URL. La subida
// real a Supabase Storage no se prueba aquí (necesita las claves de un proyecto).
import {
  DOCTOR, DOCTORA, action, check, finish, get, jar, loginWithNewTwoFactor, q,
  resetTestAccounts, userId, warmUp,
} from "./lib.mjs"

await resetTestAccounts(DOCTOR, DOCTORA)
await warmUp("/login", "/configurar-2fa")
const owner = await userId(DOCTOR)
const other = await userId(DOCTORA)
const patient = (await q(
  `insert into patients (full_name, created_by, current_doctor_id) values ('Paciente de prueba e2e', $1, $1) returning id`,
  [owner]
))[0].id
const history = (await q(`insert into medical_histories (patient_id, doctor_id) values ($1, $2) returning id`, [patient, owner]))[0].id

const a = await loginWithNewTwoFactor(DOCTOR)
const b = await loginWithNewTwoFactor(DOCTORA)
const page = `/patients/${patient}/history/${history}`
await get(a.j, page)

const file = { medicalHistoryId: history, fileName: "rx panorámica.png", fileType: "image/png", fileSize: 1000 }
let r = await action(jar(), page, "createAttachmentUpload", [file])
check("sin sesión no firma", r.status !== 200 || r.error === "No autorizado", `${r.status} ${r.error}`)
r = await action(b.j, page, "createAttachmentUpload", [file])
check("otro doctor no firma", r.error === "No autorizado", r.error)
r = await action(a.j, page, "createAttachmentUpload", [{ ...file, fileName: "x.exe", fileType: "application/x-msdownload" }])
check("rechaza tipos no permitidos", r.error === "Tipo de archivo no permitido", r.error)
r = await action(a.j, page, "createAttachmentUpload", [{ ...file, fileSize: 151 * 1024 * 1024 }])
check("rechaza más de 150 MB", r.error === "Supera el límite de 150 MB", r.error)

const save = (fileUrl) => action(a.j, page, "saveAttachment", [{
  medicalHistoryId: history, patientId: patient, fileUrl, fileName: "x.png", fileType: "image/png", fileSize: 1, category: "image",
}])
r = await save(`${other}/${patient}/${history}/1_x.png`)
check("no registra una ruta fuera de su carpeta", r.error === "No autorizado", r.error)
r = await save(`${owner}/${patient}/${history}/1_no-existe.png`)
check("no registra un archivo que no está en el bucket", /no terminó de subirse/.test(r.error ?? ""), r.error)
check("no se creó ningún adjunto", (await q(`select count(*)::int n from attachments where medical_history_id=$1`, [history]))[0].n === 0)

await q(`delete from patients where id=$1`, [patient])
await resetTestAccounts(DOCTOR, DOCTORA)
await q(`delete from audit_log where target_id in ($1, $2)`, [owner, other])
await finish()
