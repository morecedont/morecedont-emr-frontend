// Postgres local para desarrollo, sin instalar nada en la máquina (embedded-postgres).
//
//   npm run db:local            levanta la base (y la crea con el schema la primera vez)
//   npm run db:local -- --reset borra la base local y la vuelve a crear vacía
//
// Datos en .local-db/ (gitignored). Conexión para el .env local:
//   postgresql://postgres:postgres@localhost:54329/morecedont
// Solo desarrollo: nunca apunta a Supabase ni a RDS.

import EmbeddedPostgres from "embedded-postgres"
import { existsSync, readFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..")
const dataDir = join(root, ".local-db", "data")
const DB = "morecedont"
const PORT = 54329
const reset = process.argv.includes("--reset")

const pg = new EmbeddedPostgres({
  databaseDir: dataDir,
  user: "postgres",
  password: "postgres",
  port: PORT,
  persistent: true,
  onLog: () => {},
})

if (!existsSync(join(dataDir, "PG_VERSION"))) {
  console.log("Inicializando Postgres en .local-db/ ...")
  await pg.initialise()
}
await pg.start()

const admin = pg.getPgClient()
await admin.connect()
if (reset) {
  await admin.query(`DROP DATABASE IF EXISTS ${DB} WITH (FORCE)`)
  console.log(`Base ${DB} borrada.`)
}
const { rowCount } = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [DB])
await admin.end()

if (rowCount === 0) {
  await pg.createDatabase(DB)
  const client = pg.getPgClient(DB)
  await client.connect()
  // Orden: capa de Supabase y después el DDL canónico del repo.
  for (const file of ["scripts/local-db/supabase-shim.sql", "doc/schema.sql"]) {
    await client.query(readFileSync(join(root, file), "utf8"))
    console.log(`Aplicado ${file}`)
  }
  await client.end()
}

console.log(`Postgres local listo: postgresql://postgres:postgres@localhost:${PORT}/${DB}`)
console.log("Ctrl+C para detenerlo.")

const stop = async () => {
  await pg.stop()
  process.exit(0)
}
process.on("SIGINT", stop)
process.on("SIGTERM", stop)
setInterval(() => {}, 1 << 30)
