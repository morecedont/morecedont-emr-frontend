// Admin: contador de solicitudes, reinicio del 2FA de otra cuenta, rechazo de solicitudes y audit_log.
import {
  DOCTOR, DOCTORA, PASSWORD, action, check, createTempAdmin, deleteTempAdmin, finish, get,
  jar, loginWithNewTwoFactor, mailsTo, q, resetTestAccounts, userId, warmUp,
} from "./lib.mjs"
import fs from "node:fs"

await resetTestAccounts(DOCTOR, DOCTORA)
await warmUp("/login", "/configurar-2fa", "/register")
const admin = await createTempAdmin()
const doctor = await loginWithNewTwoFactor(DOCTOR)
const doctora = await loginWithNewTwoFactor(DOCTORA)
await get(admin.j, "/solicitudes")
await get(admin.j, "/dashboard")

const value = (text) => Number(text.split("\n").find((l) => /^1:-?\d+$/.test(l.trim()))?.split(":")[1])

// Contador del sidebar.
const pending = (await q(
  `select count(*)::int n from profiles p join "user" u on u.id=p.id where p.status='pending' and p.role='doctor' and u.email_verified`
))[0].n
check("el admin ve las solicitudes pendientes", value((await action(admin.j, "/dashboard", "getPendingRequestsCount", [])).text) === pending)
check("un doctor recibe 0", value((await action(doctor.j, "/dashboard", "getPendingRequestsCount", [])).text) === 0)

// Reinicio del 2FA.
const target = await userId(DOCTORA)
const self = await userId("admin-e2e@local.test")
let r = await action(doctor.j, "/solicitudes", "resetTwoFactor", [target, PASSWORD])
check("un doctor no puede reiniciar", r.error === "No autorizado", r.error)
r = await action(admin.j, "/solicitudes", "resetTwoFactor", [self, PASSWORD])
check("el admin no se reinicia a sí mismo desde aquí", /Mi perfil/.test(r.error ?? ""), r.error)
r = await action(admin.j, "/solicitudes", "resetTwoFactor", [target, "incorrecta"])
check("pide la contraseña del admin", r.error === "Tu contraseña no es correcta.", r.error)

const before = await mailsTo(DOCTORA, "Se reinició")
r = await action(admin.j, "/solicitudes", "resetTwoFactor", [target, PASSWORD])
check("reinicia el 2FA", !r.error, r.error)
const state = (await q(
  `select u.two_factor_enabled, (select count(*)::int from two_factor t where t.user_id=u.id) tf, (select count(*)::int from session s where s.user_id=u.id) sessions from "user" u where u.id=$1`,
  [target]
))[0]
check("borra el secreto y cierra sus sesiones", !state.two_factor_enabled && state.tf === 0 && state.sessions === 0, JSON.stringify(state))
check("la sesión vieja ya no entra", (await get(doctora.j, "/dashboard")).location?.startsWith("/login"))
const after = await mailsTo(DOCTORA, "Se reinició")
if (after !== null) check("le llega el correo", after === before + 1)

const again = jar()
await action(again, "/login", "signIn", [DOCTORA, PASSWORD])
check("en el próximo login configura el 2FA otra vez", (await get(again, "/dashboard")).location === "/configurar-2fa")

const audits = await q(`select action from audit_log where actor_id=$1 order by created_at`, [self])
check(
  "queda en audit_log con quién lo hizo",
  audits.some((a) => a.action === "two_factor.reset_by_admin"),
  audits.map((a) => a.action).join(",")
)

// Rechazo de solicitudes: correo al doctor, solo si confirmó su correo.
const REJ = "rechazo-e2e@local.test", REJ_UNVERIFIED = "rechazo-sin-confirmar@local.test"
const REASON = "Falta el número de colegiado"
const register = (email, phone) => action(jar(), "/register", "signUp", [{
  fullName: "Rechazo de Prueba", email, phone, password: PASSWORD, licenseNumber: "E2E-0003", specialty: "Odontología General",
}])
await q(`delete from "user" where email = any($1)`, [[REJ, REJ_UNVERIFIED]])
await q(`delete from rate_limit`)
await register(REJ, "+584129990021")
await register(REJ_UNVERIFIED, "+584129990022")
await q(`update "user" set email_verified=true where email=$1`, [REJ])
const rejId = await userId(REJ), rejUnverifiedId = await userId(REJ_UNVERIFIED)

r = await action(doctor.j, "/solicitudes", "rejectDoctor", [rejId, REASON])
check("un doctor no puede rechazar", r.error === "No autorizado", r.error)
const rejMails = await mailsTo(REJ, "no fue aprobada")
r = await action(admin.j, "/solicitudes", "rejectDoctor", [rejId, `  ${REASON}  `])
const rejected = (await q(`select status, rejection_reason from profiles where id=$1`, [rejId]))[0]
check("rechaza y guarda el motivo sin espacios", !r.error && rejected.status === "rejected" && rejected.rejection_reason === REASON, r.error ?? JSON.stringify(rejected))
if (rejMails !== null) {
  check("al doctor le llega el correo de rechazo", (await mailsTo(REJ, "no fue aprobada")) === rejMails + 1)
  r = await action(admin.j, "/solicitudes", "rejectDoctor", [rejId, REASON])
  check("rechazar dos veces no manda otro correo", !!r.error && (await mailsTo(REJ, "no fue aprobada")) === rejMails + 1, r.error)
  r = await action(admin.j, "/solicitudes", "rejectDoctor", [rejUnverifiedId])
  check("sin correo confirmado: se rechaza pero no se manda", !r.error && (await mailsTo(REJ_UNVERIFIED, "no fue aprobada")) === 0, r.error)
  check("el motivo no queda en el log del servidor", !fs.readFileSync(process.env.E2E_DEV_LOG, "utf8").includes(REASON))
}
await q(`delete from audit_log where target_id = any($1::uuid[])`, [[rejId, rejUnverifiedId]])
await q(`delete from "user" where email = any($1)`, [[REJ, REJ_UNVERIFIED]])

await deleteTempAdmin()
await resetTestAccounts(DOCTOR, DOCTORA)
await q(`delete from audit_log where actor_id=$1 or target_id in (select id from "user" where email in ($2, $3))`, [self, DOCTOR, DOCTORA])
await finish()
