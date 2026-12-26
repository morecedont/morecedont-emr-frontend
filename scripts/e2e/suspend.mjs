// Cuenta suspendida. Parte 1 (siempre): con status "suspended", el proxy manda
// todo a /cuenta-suspendida, el login termina ahí y ninguna action responde.
// Parte 2: suspendDoctor y reactivateDoctor (admin, contraseña, cierra sesiones y
// dispositivos de confianza, correo, audit_log). Los botones de /solicitudes los
// hace el rediseño; hasta que una pantalla use las actions, la parte 2 queda
// pendiente (no falla).
import {
  DOCTOR, DOCTORA, PASSWORD, action, check, createTempAdmin, deleteTempAdmin, finish, get, jar,
  loginWithNewTwoFactor, mailsTo, q, resetTestAccounts, totp, userId, warmUp,
} from "./lib.mjs"

await resetTestAccounts(DOCTOR, DOCTORA)
await warmUp("/login", "/login/verify", "/configurar-2fa", "/cuenta-suspendida", "/solicitudes", "/dashboard", "/patients")
const B = await userId(DOCTORA)
const restore = () => q(`update profiles set status='active', rejection_reason=null where id=$1`, [B])
await restore()

const doctora = await loginWithNewTwoFactor(DOCTORA)
check("activa, /patients abre", (await get(doctora.j, "/patients")).status === 200)

/** Login completo (contraseña y código) de DOCTORA. Devuelve a dónde la manda. */
async function loginDoctora() {
  const s = jar()
  const first = await action(s, "/login", "signIn", [DOCTORA, PASSWORD])
  if (first.redirect !== "/login/verify") return { s, to: first.redirect }
  for (const offset of [0, -1, 1]) {
    const r = await action(s, "/login/verify", "verifyTwoFactorLogin", [{ code: totp(doctora.secret, offset), method: "totp", trustDevice: false }])
    if (r.redirect) return { s, to: r.redirect }
  }
  return { s, to: null }
}

// ── Parte 1: el estado ───────────────────────────────────────────────────────
await q(`update profiles set status='suspended', rejection_reason='Prueba de suspensión' where id=$1`, [B])
await q(`select pg_sleep(0.1)`)
const open = await get(doctora.j, "/patients")
check("con la sesión abierta, cualquier ruta manda a /cuenta-suspendida", open.location === "/cuenta-suspendida", open.location)
check("el dashboard también", (await get(doctora.j, "/dashboard")).location === "/cuenta-suspendida")
const page = await get(doctora.j, "/cuenta-suspendida")
check("la página abre y dice el motivo", page.status === 200 && page.html.includes("suspendida") && page.html.includes("Prueba de suspensión"))
const post = await fetch(`${process.env.E2E_BASE_URL ?? "http://localhost:3000"}/patients`, {
  method: "POST",
  redirect: "manual",
  headers: { Cookie: doctora.j.header(), "Next-Action": "x", "Content-Type": "text/plain" },
  body: "[]",
})
check("una action por POST tampoco pasa (el proxy la corta)", post.status === 307 && post.headers.get("location")?.endsWith("/cuenta-suspendida"), String(post.status))
const relog = await loginDoctora()
check("al iniciar sesión termina en /cuenta-suspendida", relog.to === "/cuenta-suspendida", relog.to)
check("tampoco puede ir a otra cuenta ni volver al login", (await get(relog.s, "/login")).location === "/cuenta-suspendida")
await restore()
check("al volver a activa entra normal", (await get(relog.s, "/patients")).status === 200)

const nobody = await get(jar(), "/cuenta-suspendida")
check("sin sesión, /cuenta-suspendida manda al login", nobody.location?.startsWith("/login"), nobody.location)

// ── Parte 2: las actions del admin ───────────────────────────────────────────
const admin = await createTempAdmin()
await get(admin.j, "/solicitudes")
const probe = await action(admin.j, "/solicitudes", "reactivateDoctor", [B, "no-es-la-clave"]).catch(() => null)
if (!probe || (probe.error === null && probe.status >= 400)) {
  console.log("- pendiente: suspender y reactivar (ninguna pantalla usa todavía suspendDoctor ni reactivateDoctor)")
} else {
  await q(`delete from rate_limit`)
  const doctor = await loginWithNewTwoFactor(DOCTOR)
  let r = await action(doctor.j, "/solicitudes", "suspendDoctor", [B, null, PASSWORD])
  check("un doctor no puede suspender", r.error === "No autorizado", r.error)
  r = await action(admin.j, "/solicitudes", "suspendDoctor", [await userId("admin-e2e@local.test"), null, PASSWORD])
  check("el admin no se suspende a sí mismo", r.error === "No puedes suspender tu propia cuenta.", r.error)
  r = await action(admin.j, "/solicitudes", "suspendDoctor", [B, null, "incorrecta"])
  check("pide la contraseña del admin", r.error === "Tu contraseña no es correcta.", r.error)
  r = await action(admin.j, "/solicitudes", "suspendDoctor", [B, "x".repeat(501), PASSWORD])
  check("motivo con tope de largo", /hasta 500/.test(r.error ?? ""), r.error)

  const trusted = await loginDoctora()
  await q(`insert into verification (id, identifier, value, expires_at) values (gen_random_uuid(), 'trust-device-e2e', $1, now() + interval '1 day')`, [B])
  const mailsBefore = await mailsTo(DOCTORA, "suspendida")
  r = await action(admin.j, "/solicitudes", "suspendDoctor", [B, "Dejó la clínica", PASSWORD])
  check("el admin suspende", !r.error, r.error)
  const state = (await q(
    `select p.status, p.rejection_reason,
            (select count(*)::int from session s where s.user_id=p.id) sessions,
            (select count(*)::int from verification v where v.value=p.id::text and v.identifier like 'trust-device-%') trusted
       from profiles p where p.id=$1`, [B]))[0]
  check("queda suspendida con el motivo", state.status === "suspended" && state.rejection_reason === "Dejó la clínica", JSON.stringify(state))
  check("sin sesiones ni dispositivos de confianza", state.sessions === 0 && state.trusted === 0, JSON.stringify(state))
  check("la sesión abierta cae", (await get(trusted.s, "/patients")).location?.startsWith("/login"))
  check("queda en audit_log", (await q(`select count(*)::int n from audit_log where action='doctor.suspended' and target_id=$1`, [B]))[0].n >= 1)
  const mailsAfter = await mailsTo(DOCTORA, "suspendida")
  if (mailsAfter !== null) check("le llega el correo", mailsAfter === mailsBefore + 1)

  r = await action(admin.j, "/solicitudes", "suspendDoctor", [B, null, PASSWORD])
  check("no se suspende dos veces", r.error === "La cuenta ya está suspendida.", r.error)
  r = await action(admin.j, "/solicitudes", "approveDoctor", [B])
  check("aprobar no saltea la reactivación", /Reactivar/.test(r.error ?? ""), r.error)
  r = await action(admin.j, "/solicitudes", "rejectDoctor", [await userId(DOCTOR)])
  check("rechazar es solo para solicitudes pendientes", /Solo se pueden rechazar/.test(r.error ?? ""), r.error)
  check("el doctor activo sigue activo", (await q(`select status from profiles where id=$1`, [await userId(DOCTOR)]))[0].status === "active")

  r = await action(admin.j, "/solicitudes", "reactivateDoctor", [B, "incorrecta"])
  check("reactivar pide la contraseña", r.error === "Tu contraseña no es correcta.", r.error)
  r = await action(admin.j, "/solicitudes", "reactivateDoctor", [B, PASSWORD])
  check("el admin reactiva", !r.error, r.error)
  const back = (await q(`select status, rejection_reason from profiles where id=$1`, [B]))[0]
  check("vuelve a activa y sin motivo", back.status === "active" && back.rejection_reason === null, JSON.stringify(back))
  check("queda en audit_log", (await q(`select count(*)::int n from audit_log where action='doctor.reactivated' and target_id=$1`, [B]))[0].n >= 1)
  const again = await loginDoctora()
  check("entra de nuevo con su 2FA", again.to === "/dashboard", again.to)
}

await restore()
await deleteTempAdmin()
await resetTestAccounts(DOCTOR, DOCTORA)
await finish()
