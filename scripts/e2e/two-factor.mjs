// 2FA obligatorio: puerta, configuración, login con código, dispositivo de
// confianza, códigos de respaldo y límite de intentos.
import {
  DOCTOR, PENDING, PASSWORD, action, check, finish, get, jar, loginWithNewTwoFactor,
  mailsTo, q, rendersRedirectToLogin, resetTestAccounts, routerTree, totp, warmUp,
} from "./lib.mjs"

await resetTestAccounts(DOCTOR)
await warmUp("/login", "/login/verify", "/configurar-2fa", "/perfil")

// Sin 2FA, una cuenta activa solo puede ir a /configurar-2fa.
const first = jar()
const login = await action(first, "/login", "signIn", [DOCTOR, PASSWORD])
check("login sin 2FA va directo a /configurar-2fa", login.redirect === "/configurar-2fa", login.redirect ?? login.error)
const gate = await get(first, "/patients")
check("sin 2FA, /patients manda a /configurar-2fa", gate.location === "/configurar-2fa", gate.location)

// Una cuenta pendiente no configura 2FA: sigue en /register/pending.
const pending = jar()
const pendingLogin = await action(pending, "/login", "signIn", [PENDING, PASSWORD])
check("cuenta pendiente va a /register/pending", pendingLogin.redirect === "/register/pending", pendingLogin.redirect)

// Activar el 2FA renueva la sesión: la página que se vuelve a renderizar en la
// misma respuesta tiene que seguir en /configurar-2fa para mostrar los códigos
// de respaldo, no mandar a /login (que el proxy convertía en /dashboard).
await get(first, "/configurar-2fa")
const started = await action(first, "/configurar-2fa", "startTwoFactorSetup", [PASSWORD])
const firstSecret = (started.text.match(/"secret":"([^"]+)"/) || [])[1]
const activated = await action(first, "/configurar-2fa", "confirmTwoFactorSetup", [totp(firstSecret)], routerTree("(auth)", "configurar-2fa"))
check("al activar el 2FA la página no manda a /login", !activated.error && !rendersRedirectToLogin(activated.text), activated.error ?? (rendersRedirectToLogin(activated.text) ? "redirige a /login" : "sigue en la página"))
await resetTestAccounts(DOCTOR)

// Configuración.
const before = await mailsTo(DOCTOR, "Activaste")
const { secret, backupCodes } = await loginWithNewTwoFactor(DOCTOR)
check("configura el 2FA y da 10 códigos de respaldo", backupCodes.length === 10, String(backupCodes.length))
const after = await mailsTo(DOCTOR, "Activaste")
if (after !== null) check("llega el correo de 2FA activado", after === before + 1)
check(
  "queda en audit_log",
  (await q(`select count(*)::int n from audit_log where action='two_factor.enabled' and target_id=(select id from "user" where email=$1)`, [DOCTOR]))[0].n >= 1
)

// Login con código de la app.
const viaTotp = jar()
const step1 = await action(viaTotp, "/login", "signIn", [DOCTOR, PASSWORD])
check("con 2FA, el login pide el código", step1.redirect === "/login/verify", step1.redirect)
const wrong = await action(viaTotp, "/login/verify", "verifyTwoFactorLogin", [{ code: totp(secret, 10), method: "totp", trustDevice: false }])
check("un código incorrecto se rechaza", wrong.error === "El código no es correcto.", wrong.error)
const ok = await action(viaTotp, "/login/verify", "verifyTwoFactorLogin", [{ code: totp(secret), method: "totp", trustDevice: true }])
check("el código correcto entra", ok.redirect === "/dashboard", ok.redirect ?? ok.error)
check("con sesión y 2FA, /patients abre", (await get(viaTotp, "/patients")).status === 200)

// Dispositivo de confianza: un login nuevo desde el mismo navegador no pide código.
const trusted = jar()
for (const [k, v] of viaTotp.cookies) if (k.includes("trust_device")) trusted.cookies.set(k, v)
const trustedLogin = await action(trusted, "/login", "signIn", [DOCTOR, PASSWORD])
check("dispositivo de confianza entra sin código", trustedLogin.redirect === "/dashboard", trustedLogin.redirect)

// Código de respaldo: sirve una vez.
const viaBackup = jar()
await action(viaBackup, "/login", "signIn", [DOCTOR, PASSWORD])
const backup = await action(viaBackup, "/login/verify", "verifyTwoFactorLogin", [{ code: backupCodes[0], method: "backup", trustDevice: false }])
check("un código de respaldo entra", backup.redirect === "/dashboard", backup.redirect ?? backup.error)
const reuse = jar()
await action(reuse, "/login", "signIn", [DOCTOR, PASSWORD])
const reused = await action(reuse, "/login/verify", "verifyTwoFactorLogin", [{ code: backupCodes[0], method: "backup", trustDevice: false }])
check("el mismo código de respaldo no sirve dos veces", reused.error === "El código no es correcto.", reused.error)

// Cambiar la contraseña también renueva la sesión: la página de Mi perfil se
// vuelve a renderizar con la sesión nueva, sin mandar a /login.
await get(viaTotp, "/perfil")
const changed = await action(viaTotp, "/perfil", "changePassword", [PASSWORD, "Otra-Clave-12345"], routerTree("(dashboard)", "perfil"))
check("al cambiar la contraseña la página no manda a /login", !changed.error && !rendersRedirectToLogin(changed.text), changed.error ?? (rendersRedirectToLogin(changed.text) ? "redirige a /login" : "sigue en la página"))
const restored = await action(viaTotp, "/perfil", "changePassword", ["Otra-Clave-12345", PASSWORD])
check("la sesión nueva sigue sirviendo (vuelve a la contraseña de prueba)", !restored.error, restored.error)

// Límite por desafío: al 6.º intento hay que volver a iniciar sesión.
await q(`update two_factor set failed_verification_count=0, locked_until=null`)
const brute = jar()
await action(brute, "/login", "signIn", [DOCTOR, PASSWORD])
let last
for (let i = 0; i < 6; i++) {
  last = await action(brute, "/login/verify", "verifyTwoFactorLogin", [{ code: totp(secret, 20 + i), method: "totp", trustDevice: false }])
}
check("al 6.º código malo pide volver a iniciar sesión", /Vuelve a iniciar sesión/.test(last.text), last.error)

await resetTestAccounts(DOCTOR)
await q(`delete from audit_log where target_id=(select id from "user" where email=$1)`, [DOCTOR])
await finish()
