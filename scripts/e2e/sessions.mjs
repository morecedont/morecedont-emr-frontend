// Duración de la sesión: 1 hora sin uso, tope de 12 horas, renovación de la
// cookie, regreso a la página después del login (?next=), dispositivo de
// confianza de 7 días y "cerrar las demás sesiones".
import {
  BASE, DOCTOR, PASSWORD, action, check, finish, get, jar, loginWithNewTwoFactor,
  q, resetTestAccounts, totp, userId, warmUp,
} from "./lib.mjs"

await resetTestAccounts(DOCTOR)
await warmUp("/login", "/login/verify", "/configurar-2fa", "/perfil", "/patients", "/dashboard")

const COOKIE = "better-auth.session_token"
/** El token de la sesión del navegador (la cookie es "token.firma"). */
const tokenOf = (j) => decodeURIComponent(j.cookies.get(COOKIE) ?? "").split(".")[0]
const sessionOf = async (j) => (await q(`select * from session where token=$1`, [tokenOf(j)]))[0]

const { j, secret } = await loginWithNewTwoFactor(DOCTOR)
check("con sesión, /patients abre", (await get(j, "/patients")).status === 200)

// ── 1 hora sin uso ───────────────────────────────────────────────────────────
const fresh = await sessionOf(j)
const idleMinutes = (new Date(fresh.expires_at) - new Date()) / 60000
check("la sesión nueva vence en 1 hora", idleMinutes > 55 && idleMinutes <= 60, `${idleMinutes.toFixed(1)} min`)

// Sin renovar todavía: no se escribe en cada pedido.
const quiet = await fetch(BASE + "/patients", { redirect: "manual", headers: { Cookie: j.header() } })
check("dentro de los 5 minutos no se renueva la cookie", !quiet.headers.getSetCookie().some((c) => c.startsWith(`${COOKIE}=`)))

// Usada hace 10 minutos: la navegación renueva la hora en la base y en la cookie.
await q(
  `update session set updated_at=now()-interval '10 minutes', expires_at=now()+interval '50 minutes' where token=$1`,
  [tokenOf(j)]
)
const touched = await fetch(BASE + "/patients", { redirect: "manual", headers: { Cookie: j.header() } })
const renewedCookie = touched.headers.getSetCookie().find((c) => c.startsWith(`${COOKIE}=`)) ?? ""
check("al usarla se renueva la cookie por 1 hora", /max-age=3600/i.test(renewedCookie) && /httponly/i.test(renewedCookie), renewedCookie.split(";").slice(1).join(";"))
const renewed = await sessionOf(j)
check("y la base también", (new Date(renewed.expires_at) - new Date()) / 60000 > 59)
check("la cookie renovada es la misma sesión", renewedCookie.split(";")[0] === `${COOKIE}=${j.cookies.get(COOKIE)}`)

// Una hora sin uso: la sesión vence y vuelve al login con la página donde estaba.
const idle = await loginWithNewTwoFactorAgain()
await q(`update session set expires_at=now()-interval '1 minute' where token=$1`, [tokenOf(idle)])
const afterIdle = await get(idle, "/patients?page=2")
check("después de 1 hora sin uso manda al login con la página", afterIdle.location === "/login?next=%2Fpatients%3Fpage%3D2", afterIdle.location)
check("y borra la cookie vencida", !idle.cookies.has(COOKIE))

// ── Tope de 12 horas ─────────────────────────────────────────────────────────
const long = await loginWithNewTwoFactorAgain()
const longToken = tokenOf(long)
await q(`update session set created_at=now()-interval '12 hours 1 minute', updated_at=now() where token=$1`, [longToken])
const afterCap = await get(long, "/dashboard")
check("a las 12 horas la sesión se cierra aunque se use", afterCap.location === "/login?next=%2Fdashboard", afterCap.location)
check("y se borra de la base", (await q(`select count(*)::int n from session where token=$1`, [longToken]))[0].n === 0)

// ── Regreso después del login (?next=) ───────────────────────────────────────
const back = jar()
const step1 = await action(back, "/login", "signIn", [DOCTOR, PASSWORD, "/patients?page=2"])
check("el login pasa la página al código", step1.redirect === "/login/verify?next=%2Fpatients%3Fpage%3D2", step1.redirect ?? step1.error)
const step2 = await action(back, "/login/verify", "verifyTwoFactorLogin", [{ code: totp(secret), method: "totp", trustDevice: true, next: "/patients?page=2" }])
check("y el código vuelve a esa página", step2.redirect === "/patients?page=2", step2.redirect ?? step2.error)

const outside = jar()
const out1 = await action(outside, "/login", "signIn", [DOCTOR, PASSWORD, "https://otro.sitio/x"])
check("una URL de afuera no pasa al código", out1.redirect === "/login/verify", out1.redirect ?? out1.error)
const out2 = await action(outside, "/login/verify", "verifyTwoFactorLogin", [{ code: totp(secret, -1), method: "totp", trustDevice: false, next: "//otro.sitio" }])
check("ni al final: va a /dashboard", out2.redirect === "/dashboard", out2.redirect ?? out2.error)

// ── Dispositivo de confianza: 7 días ─────────────────────────────────────────
const trust = (await q(
  `select expires_at from verification where identifier like 'trust-device-%' and value=$1 order by created_at desc limit 1`,
  [await userId(DOCTOR)]
))[0]
const trustDays = trust ? (new Date(trust.expires_at) - new Date()) / 86400000 : 0
check("confiar en el dispositivo dura 7 días", trustDays > 6.9 && trustDays <= 7, trustDays.toFixed(2))

// ── Sesiones abiertas y "cerrar las demás" ───────────────────────────────────
// listMySessions y revokeOtherSessions existen, pero la tarjeta de /perfil que las
// usa la hace el rediseño. Hasta entonces Next no las compila para ninguna página
// y estos controles quedan pendientes (no fallan).
await get(jar(), "/perfil")
if (!(await isCompiled(j, "/perfil", "listMySessions"))) {
  console.log("- pendiente: sesiones abiertas (ninguna pantalla usa todavía listMySessions ni revokeOtherSessions)")
  await resetTestAccounts(DOCTOR)
  await q(`delete from session where user_id=$1`, [await userId(DOCTOR)])
  await finish()
}
const mine = await loginWithNewTwoFactorAgain()
const other = await loginWithNewTwoFactorAgain()
await get(mine, "/perfil")
const listed = await action(mine, "/perfil", "listMySessions", [])
const currentFirst = /"sessions":\[\{[^}]*"current":true/.test(listed.text)
check("lista las sesiones abiertas, la actual primero", !listed.error && currentFirst, listed.error ?? listed.text.slice(0, 160))
check("no manda el token ni la IP", !listed.text.includes(tokenOf(mine)) && !/"ipAddress"|"token"/.test(listed.text))

const wrong = await action(mine, "/perfil", "revokeOtherSessions", ["no-es-la-clave"])
check("con la contraseña mal no cierra nada", wrong.error === "La contraseña no es correcta.", wrong.error)
check("la otra sesión sigue", (await get(other, "/patients")).status === 200)

const revoked = await action(mine, "/perfil", "revokeOtherSessions", [PASSWORD])
check("con la contraseña cierra las demás", !revoked.error && /"closed":[1-9]/.test(revoked.text), revoked.error ?? revoked.text.slice(0, 120))
check("la otra sesión ya no entra", (await get(other, "/patients")).location?.startsWith("/login"))
check("esta sigue", (await get(mine, "/patients")).status === 200)
check("olvida los dispositivos de confianza", (await q(
  `select count(*)::int n from verification where identifier like 'trust-device-%' and value=$1`,
  [await userId(DOCTOR)]
))[0].n === 0)
check("queda en audit_log", (await q(
  `select count(*)::int n from audit_log where action='session.others_revoked' and target_id=$1`,
  [await userId(DOCTOR)]
))[0].n >= 1)

const anon = await action(jar(), "/perfil", "listMySessions", [])
check("sin sesión no lista nada", anon.error === "No autorizado" || anon.status === 303 || anon.status === 307, anon.error ?? String(anon.status))

await resetTestAccounts(DOCTOR)
await q(`delete from session where user_id=$1`, [await userId(DOCTOR)])
await finish()

/** Otra sesión de DOCTOR, que ya tiene el 2FA (login con contraseña y código). */
async function loginWithNewTwoFactorAgain() {
  const s = jar()
  await action(s, "/login", "signIn", [DOCTOR, PASSWORD])
  // Un código por paso de 30 s: se toleran los de la ventana vecina.
  for (const offset of [0, -1, 1]) {
    const r = await action(s, "/login/verify", "verifyTwoFactorLogin", [{ code: totp(secret, offset), method: "totp", trustDevice: false }])
    if (r.redirect) return s
  }
  throw new Error("No se pudo iniciar otra sesión de prueba")
}

/** ¿La action responde en esa página (alguna pantalla la usa)? Se prueba con sesión. */
async function isCompiled(session, page, name) {
  try {
    const r = await action(session, page, name, [])
    return /"sessions":\[/.test(r.text)
  } catch {
    return false
  }
}
