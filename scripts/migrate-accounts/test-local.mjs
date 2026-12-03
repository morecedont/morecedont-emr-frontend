// Prueba de la migración de cuentas contra una base LOCAL de prueba.
//
//   npm run db:local                       (en otra terminal: Postgres local)
//   node scripts/migrate-accounts/test-local.mjs
//   node scripts/migrate-accounts/test-local.mjs --app http://localhost:3002
//
// Crea la base morecedont_migtest como está hoy producción (profiles colgando de
// auth.users, sin tablas de Better Auth), con cuentas inventadas, y corre
// 1-precheck.sql, 2-migrate.sql y rollback.sql. Con --app, además inicia sesión en la
// app con la contraseña de antes; la app tiene que correr contra esa misma base:
//   DATABASE_URL=postgresql://postgres:postgres@localhost:54329/morecedont_migtest \
//   DIRECT_URL=$DATABASE_URL BETTER_AUTH_URL=http://localhost:3002 \
//   NEXT_PUBLIC_SITE_URL=http://localhost:3002 npx next dev -p 3002
//
// Solo local: corta si la base no está en localhost.
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"
import pg from "pg"
import bcrypt from "bcryptjs"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8")
const SERVER = process.env.MIGTEST_SERVER_URL ?? "postgresql://postgres:postgres@localhost:54329"
const DB = "morecedont_migtest"
const appArg = process.argv.indexOf("--app")
const APP = appArg > 0 ? process.argv[appArg + 1] : null

if (!["localhost", "127.0.0.1", "::1"].includes(new URL(SERVER.replace(/^postgres(ql)?:/, "http:")).hostname)) {
  console.error("MIGTEST_SERVER_URL tiene que ser localhost. Esta prueba borra y crea bases.")
  process.exit(2)
}

let failures = 0
const check = (label, ok, detail = "") => {
  if (!ok) failures++
  console.log(`${ok ? "✓" : "✗"} ${label}${detail !== "" ? `  (${detail})` : ""}`)
}

// ── Base como producción hoy ─────────────────────────────────────────────────
const admin = new pg.Client(`${SERVER}/postgres`)
await admin.connect()
await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`)
await admin.query(`CREATE DATABASE ${DB}`)
await admin.end()

const db = new pg.Client(`${SERVER}/${DB}`)
await db.connect()
const notices = []
db.on("notice", (n) => notices.push(n.message))
const q = async (sql, args = []) => (await db.query(sql, args)).rows

await db.query(read("scripts/local-db/supabase-shim.sql"))
await db.query(read("doc/schema.sql"))
await db.query(`
  ALTER TABLE profiles DROP CONSTRAINT profiles_id_fkey;
  DROP TABLE "session", "account", "verification", "two_factor", "rate_limit", "audit_log", "user" CASCADE;
  DROP INDEX profiles_phone_key;
  ALTER TABLE profiles ADD CONSTRAINT profiles_id_fkey FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE;
`)

// Contraseña con hash bcrypt de costo 10 y prefijo $2a$, como guarda Supabase Auth.
const OLD_PASSWORD = "Clave-de-antes-1"
const supabaseHash = (await bcrypt.hash(OLD_PASSWORD, 10)).replace(/^\$2b\$/, "$2a$")

const A = "a0000000-0000-4000-8000-00000000000a"
const B = "b0000000-0000-4000-8000-00000000000b"
const C = "c0000000-0000-4000-8000-00000000000c"
const D = "d0000000-0000-4000-8000-00000000000d"
const accounts = [
  // id, correo en auth, correo en el perfil, contraseña, confirmado, nombre, rol, estado, teléfono
  [A, "doctora.migrada@local.test", "doctora.migrada@local.test", supabaseHash, true, "Doctora Migrada", "doctor", "active", "0412-123.45 67"],
  [B, "Admin.Migrado@Local.test", "admin.migrado@local.test", supabaseHash, true, "Admin Migrado", "admin", "active", "+58 212 555 1234"],
  [C, "pendiente.migrado@local.test", "pendiente.migrado@local.test", "", false, "Pendiente Migrado", "doctor", "pending", null],
]
for (const [id, authEmail, profileEmail, hash, confirmed, name, role, status, phone] of accounts) {
  await q(`INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at) VALUES ($1, $2, $3, $4)`,
    [id, authEmail, hash, confirmed ? new Date() : null])
  await q(`INSERT INTO profiles (id, full_name, email, role, status, phone) VALUES ($1, $2, $3, $4, $5, $6)`,
    [id, name, profileEmail, role, status, phone])
}
// Cuenta de Supabase sin perfil (un registro que quedó a medias): no se migra.
await q(`INSERT INTO auth.users (id, email, encrypted_password) VALUES ($1, 'huerfana@local.test', $2)`, [D, supabaseHash])
const patient = (await q(
  `INSERT INTO patients (full_name, created_by, current_doctor_id) VALUES ('Paciente de prueba', $1, $1) RETURNING id`, [A]
))[0].id

// ── 1. Revisión ──────────────────────────────────────────────────────────────
const pre = (await db.query(read("scripts/migrate-accounts/1-precheck.sql"))).at(-1).rows
const row = (n) => pre.find((r) => r.control.startsWith(n))
check("revisión: nada frena", pre.filter((r) => r.resultado === "FRENA").every((r) => Number(r.cantidad) === 0),
  pre.filter((r) => r.resultado === "FRENA" && Number(r.cantidad) > 0).map((r) => r.control).join(", "))
check("revisión: 3 cuentas se migran", Number(row("Se migran").cantidad) === 3)
check("revisión: 2 teléfonos cambian de formato", Number(row("Teléfono que cambia").cantidad) === 2)
check("revisión: 1 sin contraseña", Number(row("Sin contraseña").cantidad) === 1)
check("revisión: 1 en auth.users sin perfil", Number(row("Cuentas de auth.users sin perfil").cantidad) === 1)

// ── 2. Migración ─────────────────────────────────────────────────────────────
await db.query(read("scripts/migrate-accounts/2-migrate.sql"))
const users = await q(`SELECT id, email, email_verified, two_factor_enabled, name FROM "user" ORDER BY email`)
check("copia 3 cuentas con el mismo id", users.length === 3 && [A, B, C].every((id) => users.some((u) => u.id === id)))
check("no copia la cuenta sin perfil", !users.some((u) => u.id === D))
check("correos en minúscula", users.some((u) => u.email === "admin.migrado@local.test"))
check("todas con el correo confirmado y sin 2FA", users.every((u) => u.email_verified && !u.two_factor_enabled))
const accs = await q(`SELECT user_id, account_id, password FROM account WHERE provider_id = 'credential'`)
check("cuenta con contraseña para A y B, no para C", accs.length === 2 && !accs.some((a) => a.user_id === C))
check("account_id es el id de la cuenta", accs.every((a) => a.account_id === a.user_id))
const accA = accs.find((a) => a.user_id === A)
check("la contraseña de antes sigue sirviendo", accA && (await bcrypt.compare(OLD_PASSWORD, accA.password)))
const phones = Object.fromEntries((await q(`SELECT id, phone FROM profiles`)).map((r) => [r.id, r.phone]))
check("teléfono venezolano local a +58", phones[A] === "+584121234567", phones[A])
check("teléfono con espacios a +58", phones[B] === "+582125551234", phones[B])
check("teléfono vacío queda vacío", phones[C] === null)
const fk = async () => (await q(`
  SELECT conname, confrelid::regclass::text AS target FROM pg_constraint
  WHERE conrelid = 'public.profiles'::regclass AND contype = 'f' AND conkey = ARRAY[
    (SELECT attnum FROM pg_attribute WHERE attrelid = 'public.profiles'::regclass AND attname = 'id')]`))
let fks = await fk()
check("profiles.id apunta a \"user\"", fks.length === 1 && fks[0].target === '"user"', JSON.stringify(fks))
check("se crea profiles_phone_key", (await q(`SELECT 1 FROM pg_indexes WHERE indexname = 'profiles_phone_key'`)).length === 1)
check("el paciente sigue igual", (await q(`SELECT current_doctor_id FROM patients WHERE id = $1`, [patient]))[0]?.current_doctor_id === A)
check("avisa cuántas migró", notices.some((n) => n.includes("3 perfiles")), notices.at(-1))

// Correrla de nuevo no duplica nada.
await db.query(read("scripts/migrate-accounts/2-migrate.sql"))
check("se puede correr dos veces sin duplicar",
  (await q(`SELECT count(*)::int n FROM "user"`))[0].n === 3 && (await q(`SELECT count(*)::int n FROM account`))[0].n === 2)

// ── Volver atrás y lo que frena ──────────────────────────────────────────────
await db.query(read("scripts/migrate-accounts/rollback.sql"))
fks = await fk()
check("rollback: profiles.id vuelve a auth.users", fks.length === 1 && fks[0].target === "auth.users", JSON.stringify(fks))

const expectStop = async (label, setup, undo, pattern) => {
  await q(setup)
  let error = null
  try {
    await db.query(read("scripts/migrate-accounts/2-migrate.sql"))
  } catch (err) {
    error = err.message
    await db.query("ROLLBACK").catch(() => {})
  }
  const still = (await fk())[0]?.target === "auth.users"
  check(`frena: ${label}`, !!error && pattern.test(error) && still, error ?? "no frenó")
  await q(undo)
}
await expectStop("teléfono inválido", `UPDATE profiles SET phone = 'llamar a la clínica' WHERE id = '${C}'`,
  `UPDATE profiles SET phone = NULL WHERE id = '${C}'`, /teléfonos no se pueden/)
await expectStop("teléfono repetido", `UPDATE profiles SET phone = '04121234567' WHERE id = '${C}'`,
  `UPDATE profiles SET phone = NULL WHERE id = '${C}'`, /teléfonos repetidos/)
await expectStop("correo distinto", `UPDATE profiles SET email = 'otro@local.test' WHERE id = '${C}'`,
  `UPDATE profiles SET email = 'pendiente.migrado@local.test' WHERE id = '${C}'`, /correo distinto/)
await expectStop("cuenta bloqueada", `UPDATE auth.users SET banned_until = now() + interval '1 day' WHERE id = '${C}'`,
  `UPDATE auth.users SET banned_until = NULL WHERE id = '${C}'`, /borradas o bloqueadas/)

// Migrar de nuevo deja la base lista para probar la app.
await db.query(read("scripts/migrate-accounts/2-migrate.sql"))
check("después del rollback se vuelve a migrar", (await fk())[0]?.target === '"user"')
await db.end()

// ── Opcional: iniciar sesión en la app con la contraseña de antes ───────────
if (APP) {
  process.env.E2E_BASE_URL = APP
  process.env.E2E_DATABASE_URL = `${SERVER}/${DB}`
  process.env.E2E_PASSWORD = OLD_PASSWORD
  const lib = await import("../e2e/lib.mjs")
  await lib.warmUp("/login", "/configurar-2fa")
  const a = lib.jar()
  const login = await lib.action(a, "/login", "signIn", ["doctora.migrada@local.test", OLD_PASSWORD])
  check("app: la doctora migrada entra con su contraseña de antes", login.redirect === "/dashboard", login.redirect ?? login.error)
  const gate = await lib.get(a, "/patients")
  check("app: antes de seguir tiene que configurar el 2FA", gate.location === "/configurar-2fa", gate.location)
  const b = lib.jar()
  const upper = await lib.action(b, "/login", "signIn", ["ADMIN.Migrado@local.test", OLD_PASSWORD])
  check("app: el correo entra sin importar mayúsculas", upper.redirect === "/dashboard", upper.redirect ?? upper.error)
  const wrong = await lib.action(lib.jar(), "/login", "signIn", ["doctora.migrada@local.test", "otra-clave-99"])
  check("app: una contraseña equivocada no entra", !wrong.redirect && !!wrong.error, wrong.error)
  const noPassword = await lib.action(lib.jar(), "/login", "signIn", ["pendiente.migrado@local.test", OLD_PASSWORD])
  check("app: la cuenta sin contraseña no entra", !noPassword.redirect && !!noPassword.error, noPassword.error)

  // Sin contraseña entra con "Olvidé mi contraseña": Better Auth crea la cuenta
  // "credential" al restablecerla.
  await lib.warmUp("/forgot-password", `/reset-password?token=x`)
  await lib.action(lib.jar(), "/forgot-password", "requestPasswordReset", ["pendiente.migrado@local.test"])
  await new Promise((r) => setTimeout(r, 1500))
  const token = (await lib.q(
    `SELECT identifier FROM verification WHERE identifier LIKE 'reset-password:%' AND value = $1 ORDER BY created_at DESC LIMIT 1`, [C]
  ))[0]?.identifier.slice("reset-password:".length)
  check("app: la cuenta sin contraseña puede pedir el link", !!token)
  const NEW_PASSWORD = "Clave-nueva-22"
  const reset = await lib.action(lib.jar(), `/reset-password?token=${token}`, "resetPassword", [token, NEW_PASSWORD])
  check("app: restablece la contraseña", !reset.error, reset.error ?? "")
  const after = await lib.action(lib.jar(), "/login", "signIn", ["pendiente.migrado@local.test", NEW_PASSWORD])
  check("app: entra con la nueva y sigue pendiente", after.redirect === "/register/pending", after.redirect ?? after.error)
  await lib.db.end()
}

console.log(failures ? `\n${failures} fallaron` : "\nTodo bien")
process.exit(failures ? 1 : 0)
