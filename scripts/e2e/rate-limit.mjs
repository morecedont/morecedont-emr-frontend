// Límite de intentos (tabla rate_limit) y su registro en audit_log.
import {
  DOCTOR, DOCTORA, PASSWORD, action, check, finish, get, jar, loginWithNewTwoFactor,
  mailsTo, q, resetTestAccounts, warmUp,
} from "./lib.mjs"

await resetTestAccounts(DOCTOR, DOCTORA)
await q(`delete from audit_log where action='rate_limit.exceeded'`)
await warmUp("/login", "/forgot-password", "/configurar-2fa")

// Login: 8 intentos por correo cada 15 minutos.
const j = jar()
let r
for (let i = 1; i <= 8; i++) r = await action(j, "/login", "signIn", [DOCTOR, `incorrecta-${i}`])
check("8 intentos con contraseña mala responden normal", r.error === "Correo o contraseña incorrectos", r.error)
r = await action(j, "/login", "signIn", [DOCTOR, `incorrecta-9`])
check("el 9.º se frena", /^Demasiados intentos\. Espera \d+ minutos/.test(r.error ?? ""), r.error)
r = await action(j, "/login", "signIn", [DOCTOR, PASSWORD])
check("frenado, ni con la contraseña buena entra", /^Demasiados intentos/.test(r.error ?? ""), r.error)

const keys = await q(`select key from rate_limit`)
check("las claves no guardan el correo en claro", keys.length > 0 && keys.every((k) => !k.key.includes("@")))
check(
  "el límite superado queda una sola vez en audit_log",
  (await q(`select count(*)::int n from audit_log where action='rate_limit.exceeded' and metadata->>'scope'='login:email'`))[0].n === 1
)

// Un login correcto reinicia el contador del correo.
await q(`delete from rate_limit`)
for (let i = 0; i < 3; i++) await action(jar(), "/login", "signIn", [DOCTOR, "incorrecta"])
await action(jar(), "/login", "signIn", [DOCTOR, PASSWORD])
check(
  "un login correcto borra el contador del correo",
  (await q(`select count(*)::int n from rate_limit where key like 'login:email:%'`))[0].n === 0
)

// Recuperación: 3 correos por hora, con la misma respuesta.
const before = await mailsTo(DOCTORA, "Restablece")
const answers = []
for (let i = 0; i < 4; i++) answers.push(await action(jar(), "/forgot-password", "requestPasswordReset", [DOCTORA]))
check("la recuperación responde igual las 4 veces", answers.every((a) => a.status === 200 && !a.error))
const sent = await mailsTo(DOCTORA, "Restablece")
if (sent !== null) check("salen solo 3 correos de recuperación", sent - before === 3, String(sent - before))

// Acciones que piden contraseña: 5 por cuenta cada 15 minutos (empezar el 2FA usa 1).
const { j: session } = await loginWithNewTwoFactor(DOCTOR)
await get(session, "/perfil")
for (let i = 0; i < 4; i++) r = await action(session, "/perfil", "regenerateBackupCodes", ["incorrecta"])
check("contraseña mala en /perfil responde normal", r.error === "La contraseña no es correcta.", r.error)
r = await action(session, "/perfil", "regenerateBackupCodes", ["incorrecta"])
check("al pasar el límite se frena", /^Demasiados intentos/.test(r.error ?? ""), r.error)
r = await action(session, "/perfil", "changePassword", [PASSWORD, "Otra-Clave-12345"])
check("el límite es compartido con cambiar la contraseña", /^Demasiados intentos/.test(r.error ?? ""), r.error)

await resetTestAccounts(DOCTOR, DOCTORA)
await q(`delete from audit_log where target_id in (select id from "user" where email in ($1, $2)) or action='rate_limit.exceeded'`, [DOCTOR, DOCTORA])
await finish()
