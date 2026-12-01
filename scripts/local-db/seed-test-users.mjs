// Cuentas de prueba SOLO para el Postgres local (npm run db:local).
//
//   npm run db:local:seed
//
// Inserta los usuarios como lo hará la migración desde Supabase: misma fila en
// auth.users (por el FK de profiles), user + account "credential" de Better Auth
// con el hash bcrypt, y el perfil. Así se prueba que una contraseña bcrypt de
// Supabase entra con Better Auth. Se puede correr varias veces.

import pg from "pg"
import bcrypt from "bcryptjs"

const URL = "postgresql://postgres:postgres@localhost:54329/morecedont"
const PASSWORD = "Prueba-local-123"

const USERS = [
  { email: "admin@local.test", name: "Admin Local", role: "admin", status: "active" },
  { email: "doctora@local.test", name: "Doctora A Local", role: "doctor", status: "active" },
  { email: "doctor@local.test", name: "Doctor B Local", role: "doctor", status: "active" },
  { email: "pendiente@local.test", name: "Doctor Pendiente", role: "doctor", status: "pending" },
  { email: "rechazado@local.test", name: "Doctor Rechazado", role: "doctor", status: "rejected" },
]

const client = new pg.Client({ connectionString: URL })
await client.connect()
// Cost 10 y prefijo $2a$, como los hashes de Supabase Auth.
const hash = await bcrypt.hash(PASSWORD, 10)

for (const u of USERS) {
  await client.query("BEGIN")
  const { rows } = await client.query(
    `INSERT INTO "user" (name, email, email_verified) VALUES ($1, $2, true)
     ON CONFLICT (email) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
    [u.name, u.email]
  )
  const id = rows[0].id
  await client.query(
    `INSERT INTO auth.users (id, email, encrypted_password, email_confirmed_at)
     VALUES ($1, $2, $3, now()) ON CONFLICT (id) DO NOTHING`,
    [id, u.email, hash]
  )
  await client.query(`DELETE FROM account WHERE user_id = $1 AND provider_id = 'credential'`, [id])
  await client.query(
    `INSERT INTO account (account_id, provider_id, user_id, password) VALUES ($1::text, 'credential', $1::uuid, $2)`,
    [id, hash]
  )
  await client.query(
    `INSERT INTO profiles (id, full_name, email, role, status, license_number, specialty)
     VALUES ($1, $2, $3, $4, $5, 'LOCAL-0000', 'Odontología General')
     ON CONFLICT (id) DO UPDATE SET role = EXCLUDED.role, status = EXCLUDED.status`,
    [id, u.name, u.email, u.role, u.status]
  )
  await client.query("COMMIT")
  console.log(`${u.status.padEnd(8)} ${u.role.padEnd(6)} ${u.email}`)
}

await client.end()
console.log(`\nContraseña de todas: ${PASSWORD}`)
