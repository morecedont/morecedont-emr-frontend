// Ayudas para las pruebas de punta a punta de auth (scripts/e2e/*.mjs).
// Llaman a las Server Actions por HTTP, como el navegador, contra `next dev` y una
// base LOCAL. Nunca contra staging ni producción: ver README.md.
import fs from "node:fs"
import crypto from "node:crypto"
import path from "node:path"
import { createRequire } from "node:module"
import { fileURLToPath } from "node:url"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const pg = createRequire(path.join(ROOT, "package.json"))("pg")

export const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000"
const DATABASE_URL = process.env.E2E_DATABASE_URL ?? "postgresql://postgres:postgres@localhost:54329/morecedont"
// La de scripts/local-db/seed-test-users.mjs (solo existe en la base local).
export const PASSWORD = process.env.E2E_PASSWORD ?? "Prueba-local-123"
/** Log de `next dev` (stdout), para leer los correos de prueba. Opcional. */
const DEV_LOG = process.env.E2E_DEV_LOG

// Solo local: las pruebas borran filas y cambian el 2FA de las cuentas de prueba.
for (const [name, url] of [["E2E_BASE_URL", BASE], ["E2E_DATABASE_URL", DATABASE_URL]]) {
  const host = new URL(url.replace(/^postgres(ql)?:/, "http:")).hostname
  if (!["localhost", "127.0.0.1", "::1"].includes(host)) {
    console.error(`${name} tiene que apuntar a localhost (es ${host}). Estas pruebas no corren contra otra base.`)
    process.exit(2)
  }
}

export const db = new pg.Client(DATABASE_URL)
await db.connect()
export const q = async (sql, args = []) => (await db.query(sql, args)).rows

// ── Resultado ────────────────────────────────────────────────────────────────
let failures = 0
export function check(label, ok, detail = "") {
  if (!ok) failures++
  console.log(`${ok ? "✓" : "✗"} ${label}${detail ? `  (${detail})` : ""}`)
}
export async function finish() {
  await db.end()
  console.log(failures ? `\n${failures} fallaron` : "\nTodo bien")
  process.exit(failures ? 1 : 0)
}

// ── HTTP ─────────────────────────────────────────────────────────────────────
export function jar() {
  const cookies = new Map()
  return {
    cookies,
    header: () => [...cookies].map(([k, v]) => `${k}=${v}`).join("; "),
    store(res) {
      for (const c of res.headers.getSetCookie()) {
        const [kv, ...attrs] = c.split(";")
        const i = kv.indexOf("=")
        const name = kv.slice(0, i)
        if (attrs.some((a) => /max-age=0/i.test(a)) || kv.slice(i + 1) === "") cookies.delete(name)
        else cookies.set(name, kv.slice(i + 1))
      }
    },
  }
}

function actionId(name) {
  const file = path.join(ROOT, ".next/dev/server/server-reference-manifest.json")
  const manifest = JSON.parse(fs.readFileSync(file, "utf8"))
  return Object.entries(manifest.node).find(([, v]) => v.exportedName === name)?.[0]
}

/**
 * Llama a una Server Action desde una página que la importa (Next 16 solo expone
 * en cada página las actions que esa página usa; antes hay que abrirla con get()).
 */
export async function action(j, page, name, args, extraHeaders = {}) {
  const id = actionId(name)
  if (!id) throw new Error(`No está compilada la action ${name}: abre antes ${page} con get().`)
  const res = await fetch(BASE + page, {
    method: "POST",
    redirect: "manual",
    headers: {
      "Next-Action": id,
      "Content-Type": "text/plain;charset=UTF-8",
      Accept: "text/x-component",
      Origin: BASE,
      Cookie: j.header(),
      ...extraHeaders,
    },
    body: JSON.stringify(args),
  })
  j.store(res)
  const text = await res.text()
  const error = (text.match(/"error":"([^"$][^"]*)"/) || [])[1] ?? null
  const redirect = res.headers.get("x-action-redirect")?.split(";")[0] ?? null
  return { status: res.status, redirect, error, text }
}

/**
 * Header que manda el navegador con cada action: con él, Next vuelve a renderizar
 * la página en la misma respuesta (como pasa en la app de verdad).
 */
export function routerTree(...segments) {
  let node = ["__PAGE__", {}]
  for (const seg of [...segments].reverse()) node = [seg, { children: node }]
  return { "Next-Router-State-Tree": encodeURIComponent(JSON.stringify(["", { children: node }, null, null, true])) }
}

/** True si la respuesta de una action trae un redirect a /login en el render de la página. */
export const rendersRedirectToLogin = (text) => /NEXT_REDIRECT[^"]*\/login/.test(text) || (/NEXT_REDIRECT/.test(text) && text.includes('"/login'))

export async function get(j, page) {
  const res = await fetch(BASE + page, { redirect: "manual", headers: { Cookie: j.header() } })
  j.store(res)
  const location = res.headers.get("location")?.replace(BASE, "") ?? null
  return { status: res.status, location, html: res.status === 200 ? await res.text() : "" }
}

/** Abre las páginas para que Next compile sus actions. */
export async function warmUp(...pages) {
  for (const p of pages) await get(jar(), p)
}

// ── 2FA ──────────────────────────────────────────────────────────────────────
function base32(s) {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
  let bits = ""
  for (const ch of s.replace(/=+$/, "").toUpperCase()) bits += A.indexOf(ch).toString(2).padStart(5, "0")
  const out = []
  for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2))
  return Buffer.from(out)
}

/** Código TOTP actual (RFC 6238, SHA-1, 30 s, 6 dígitos), como la app. */
export function totp(secret, offsetSteps = 0) {
  const buf = Buffer.alloc(8)
  buf.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 1000 / 30) + offsetSteps))
  const h = crypto.createHmac("sha1", base32(secret)).update(buf).digest()
  const o = h[h.length - 1] & 0xf
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0")
}

/** Inicia sesión y configura el 2FA. Devuelve la sesión, el secreto y los códigos. */
export async function loginWithNewTwoFactor(email) {
  const j = jar()
  await action(j, "/login", "signIn", [email, PASSWORD])
  await get(j, "/configurar-2fa")
  const start = await action(j, "/configurar-2fa", "startTwoFactorSetup", [PASSWORD])
  const secret = (start.text.match(/"secret":"([^"]+)"/) || [])[1]
  const backupCodes = start.text.match(/[a-zA-Z0-9]{5}-[a-zA-Z0-9]{5}/g) ?? []
  if (!secret) throw new Error(`No se pudo empezar el 2FA de ${email}: ${start.error ?? start.status}`)
  const confirm = await action(j, "/configurar-2fa", "confirmTwoFactorSetup", [totp(secret)])
  if (confirm.error) throw new Error(`No se pudo confirmar el 2FA de ${email}: ${confirm.error}`)
  return { j, secret, backupCodes }
}

// ── Cuentas de prueba ────────────────────────────────────────────────────────
export const DOCTOR = "doctor@local.test"
export const DOCTORA = "doctora@local.test"
export const PENDING = "pendiente@local.test"
/** Admin que crea y borra cada prueba (admin@local.test puede tener un 2FA real). */
export const TEMP_ADMIN = "admin-e2e@local.test"

export async function userId(email) {
  return (await q(`select id from "user" where email=$1`, [email]))[0]?.id
}

/** Deja las cuentas de prueba sin 2FA ni límites, como antes de correr. */
export async function resetTestAccounts(...emails) {
  await q(
    `delete from two_factor where user_id in (select id from "user" where email = any($1))`,
    [emails]
  )
  await q(`update "user" set two_factor_enabled=false where email = any($1)`, [emails])
  await q(`delete from verification where identifier like 'trust-device-%' and value in (select id::text from "user" where email = any($1))`, [emails])
  await q(`delete from rate_limit`)
}

export async function createTempAdmin() {
  await q(`delete from "user" where email=$1`, [TEMP_ADMIN])
  await get(jar(), "/register")
  await action(jar(), "/register", "signUp", [{
    fullName: "Admin de Prueba",
    email: TEMP_ADMIN,
    phone: "+584129990099",
    password: PASSWORD,
    licenseNumber: "E2E-0001",
    specialty: "Odontología General",
  }])
  await q(`update "user" set email_verified=true where email=$1`, [TEMP_ADMIN])
  await q(`update profiles set status='active', role='admin' where email=$1`, [TEMP_ADMIN])
  return loginWithNewTwoFactor(TEMP_ADMIN)
}

export async function deleteTempAdmin() {
  await q(`delete from "user" where email=$1`, [TEMP_ADMIN])
}

// ── Correos de prueba (en dev se escriben en el log, no se mandan) ──────────
export async function mailsTo(to, subjectPart) {
  if (!DEV_LOG) return null
  await new Promise((r) => setTimeout(r, 1500))
  return fs
    .readFileSync(DEV_LOG, "utf8")
    .split(/\r?\n/)
    .filter((l) => l.includes("[email local]") && l.includes(to) && l.includes(subjectPart)).length
}
