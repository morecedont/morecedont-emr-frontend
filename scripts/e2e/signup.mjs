// Registro sin enumeración de cuentas: con un correo que ya tiene cuenta, el
// formulario y la pantalla de verificación responden igual que con uno nuevo,
// y el aviso le llega solo al dueño del correo.
import { DOCTOR, PASSWORD, action, check, finish, get, jar, mailsTo, q, warmUp } from "./lib.mjs"

const NEW = "registro-e2e@local.test"
const cleanup = async () => {
  await q(`delete from "user" where email=$1`, [NEW])
  await q(`delete from verification where identifier like $1`, [`%${NEW}`])
  await q(`delete from rate_limit`)
}
await cleanup()
await q(`delete from verification where identifier = $1`, [`email-verification-otp-${DOCTOR}`])
await warmUp("/register", "/register/verify?email=x%40local.test")

const form = (email, phone) => ({
  fullName: "Registro de Prueba",
  email,
  phone,
  password: PASSWORD,
  licenseNumber: "E2E-0002",
  specialty: "Odontología General",
})
const shape = (r) => ({ status: r.status, error: r.error, redirect: r.redirect?.replace(/email=[^&]+/, "email=…") })

const usersBefore = (await q(`select count(*)::int n from "user"`))[0].n
const mailsBefore = await mailsTo(DOCTOR, "Ya tienes una cuenta")
const nuevo = await action(jar(), "/register", "signUp", [form(NEW, "+584129990011")])
const existente = await action(jar(), "/register", "signUp", [form(DOCTOR.toUpperCase(), "+584129990012")])
check("correo nuevo: va a verificar el código", nuevo.redirect?.startsWith("/register/verify"), nuevo.redirect ?? nuevo.error)
check("correo con cuenta: misma respuesta que uno nuevo",
  JSON.stringify(shape(existente)) === JSON.stringify(shape(nuevo)), JSON.stringify(shape(existente)))
check("correo con cuenta: no se crea otra cuenta",
  (await q(`select count(*)::int n from "user"`))[0].n === usersBefore + 1)
if (mailsBefore !== null) {
  check("correo con cuenta: al dueño le llega el aviso", (await mailsTo(DOCTOR, "Ya tienes una cuenta")) === mailsBefore + 1)
}

// Pantalla de verificación: mismas respuestas para los dos correos.
const verify = (email) => action(jar(), "/register/verify", "verifyEmailCode", [email, "000000"])
const resend = (email) => action(jar(), "/register/verify", "resendVerificationCode", [email])
const vNuevo = await verify(NEW), vExistente = await verify(DOCTOR)
check("código incorrecto: mismo mensaje", vNuevo.error === vExistente.error, `${vNuevo.error} | ${vExistente.error}`)
// Un código vencido guardado no cambia el mensaje (si no, delataría la cuenta).
await q(`update verification set expires_at = now() - interval '1 minute' where identifier = $1`, [`email-verification-otp-${NEW}`])
const vVencido = await verify(NEW), vSinCuenta = await verify("nadie-e2e@local.test")
check("código vencido: mismo mensaje que un correo sin cuenta", vVencido.error === vSinCuenta.error, `${vVencido.error} | ${vSinCuenta.error}`)
const rNuevo = await resend(NEW), rExistente = await resend(DOCTOR)
check("reenviar código justo después: misma respuesta", rNuevo.error === rExistente.error, `${rNuevo.error} | ${rExistente.error}`)
check("reenviar código justo después: pide esperar", rNuevo.error?.includes("Espera un minuto"), rNuevo.error ?? "")
// Pasado el minuto (se simula borrando la espera): los dos reciben {} y el
// siguiente pedido vuelve a esperar.
await q(`delete from rate_limit where key like 'resend-code:wait:%'`)
const codesBefore = await mailsTo(DOCTOR, "es tu código")
const [r2Nuevo, r2Existente] = [await resend(NEW), await resend(DOCTOR)]
if (codesBefore !== null) {
  check("a una cuenta ya verificada no le llega un código", (await mailsTo(DOCTOR, "es tu código")) === codesBefore)
}
check("después del minuto: se puede reenviar", r2Nuevo.error === null && r2Existente.error === null, `${r2Nuevo.error} | ${r2Existente.error}`)
const [r3Nuevo, r3Existente] = [await resend(NEW), await resend(DOCTOR)]
check("y el siguiente vuelve a esperar, igual para los dos", r3Nuevo.error === r3Existente.error && !!r3Nuevo.error, `${r3Nuevo.error} | ${r3Existente.error}`)

const p1 = await get(jar(), `/register/verify?email=${encodeURIComponent(NEW)}`)
const p2 = await get(jar(), `/register/verify?email=${encodeURIComponent(DOCTOR)}`)
const strip = (h, e) => h.replaceAll(e, "").replaceAll(encodeURIComponent(e), "").replace(/<script[\s\S]*?<\/script>/g, "")
check("la pantalla de verificación se ve igual", p1.status === p2.status && strip(p1.html, NEW).length > 0 && strip(p1.html, NEW) === strip(p2.html, DOCTOR), `${p1.status}/${p2.status}`)

await cleanup()
await finish()
