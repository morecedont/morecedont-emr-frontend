// Alertas de seguridad a los admins: cuando una cuenta se bloquea por códigos 2FA
// incorrectos o supera el límite de intentos de login, cada admin activo recibe un
// correo, como mucho uno por cuenta cada hora. Los correos se leen del log de
// `next dev` (E2E_DEV_LOG); sin él, esos controles no corren.
import {
  DOCTOR, DOCTORA, PASSWORD, TEMP_ADMIN, action, check, createTempAdmin, deleteTempAdmin, finish, jar,
  loginWithNewTwoFactor, mailsTo, q, resetTestAccounts, totp, userId, warmUp,
} from "./lib.mjs"

await resetTestAccounts(DOCTOR, DOCTORA)
await warmUp("/login", "/login/verify", "/configurar-2fa")
await createTempAdmin()
const { secret } = await loginWithNewTwoFactor(DOCTOR)
const A = await userId(DOCTOR)
const LOCKED = "se bloqueó por códigos"
const LIMIT = "límite de intentos de inicio de sesión"

/** Lleva la cuenta al bloqueo del 2FA y devuelve el error del intento bloqueado. */
async function lockDoctor() {
  await q(`update two_factor set failed_verification_count=9, locked_until=null where user_id=$1`, [A])
  const s = jar()
  await action(s, "/login", "signIn", [DOCTOR, PASSWORD])
  await action(s, "/login/verify", "verifyTwoFactorLogin", [{ code: totp(secret, 30), method: "totp", trustDevice: false }])
  return (await action(s, "/login/verify", "verifyTwoFactorLogin", [{ code: totp(secret), method: "totp", trustDevice: false }])).error
}

// ── Bloqueo del 2FA ──────────────────────────────────────────────────────────
const lockedBefore = await mailsTo(TEMP_ADMIN, LOCKED)
const lockError = await lockDoctor()
check("la cuenta se bloquea", /Espera 15 minutos/.test(lockError ?? ""), lockError)
check("audit_log guarda qué cuenta se bloqueó", (await q(
  `select count(*)::int n from audit_log where action='two_factor.locked' and target_id=$1`, [A]))[0].n >= 1)
const lockedAfter = await mailsTo(TEMP_ADMIN, LOCKED)
if (lockedAfter !== null) {
  check("el admin recibe la alerta", lockedAfter === lockedBefore + 1, `${lockedBefore} → ${lockedAfter}`)
  await lockDoctor()
  check("un segundo bloqueo en la misma hora no repite el correo", (await mailsTo(TEMP_ADMIN, LOCKED)) === lockedAfter)
  const doctorMails = await mailsTo(DOCTOR, LOCKED)
  check("el doctor bloqueado no recibe la alerta de admin", doctorMails === 0, String(doctorMails))
}
await q(`update two_factor set failed_verification_count=0, locked_until=null where user_id=$1`, [A])

// ── Límite de login ──────────────────────────────────────────────────────────
async function wrongPasswords(email, times) {
  let last
  for (let i = 0; i < times; i++) last = await action(jar(), "/login", "signIn", [email, "no-es-la-clave"])
  return last
}
await q(`delete from rate_limit where key like 'login:%'`)
const limitBefore = await mailsTo(TEMP_ADMIN, LIMIT)
const limited = await wrongPasswords(DOCTORA, 9)
check("al 9.º intento salta el límite", /Demasiados intentos/.test(limited.error ?? ""), limited.error)
const limitAfter = await mailsTo(TEMP_ADMIN, LIMIT)
if (limitAfter !== null) {
  check("el admin recibe la alerta del límite", limitAfter === limitBefore + 1, `${limitBefore} → ${limitAfter}`)
  await q(`delete from rate_limit where key like 'login:%'`)
  await wrongPasswords(DOCTORA, 9)
  check("otra vez en la misma hora no repite el correo", (await mailsTo(TEMP_ADMIN, LIMIT)) === limitAfter)
  await q(`delete from rate_limit where key like 'login:%'`)
  await wrongPasswords("nadie-e2e@local.test", 9)
  check("un correo sin cuenta no genera alerta", (await mailsTo(TEMP_ADMIN, LIMIT)) === limitAfter)
}

await deleteTempAdmin()
await resetTestAccounts(DOCTOR, DOCTORA)
await q(`delete from audit_log where target_id = any($1::uuid[])`, [[A, await userId(DOCTORA)]])
await finish()
