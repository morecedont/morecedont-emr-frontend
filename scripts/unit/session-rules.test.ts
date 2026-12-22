// Prueba de las reglas de sesión (src/lib/session-rules.ts): npm run test:unit.
import { test } from "node:test"
import assert from "node:assert/strict"
import {
  describeDevice,
  isPastMaxAge,
  loginUrlWithNext,
  needsIdleRefresh,
  safeNextPath,
} from "../../src/lib/session-rules.ts"

const now = new Date("2026-12-21T20:00:00Z")
const hoursAgo = (h: number) => new Date(now.getTime() - h * 3600_000)
const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000)

test("tope de 12 horas desde el login", () => {
  assert.equal(isPastMaxAge(hoursAgo(11.9), now), false)
  assert.equal(isPastMaxAge(hoursAgo(12), now), true)
  assert.equal(isPastMaxAge(hoursAgo(30), now), true)
  assert.equal(isPastMaxAge("no es fecha", now), true, "una fecha rota cuenta como vencida")
})

test("la hora sin uso se renueva cada 5 minutos, no en cada pedido", () => {
  assert.equal(needsIdleRefresh(minutesAgo(1), now), false)
  assert.equal(needsIdleRefresh(minutesAgo(5), now), true)
  assert.equal(needsIdleRefresh(minutesAgo(50), now), true)
})

test("next acepta solo rutas internas", () => {
  assert.equal(safeNextPath("/patients/abc"), "/patients/abc")
  assert.equal(safeNextPath("/patients?page=2&q=x#top"), "/patients?page=2&q=x#top")
  assert.equal(safeNextPath("/agenda"), "/agenda")
})

test("next rechaza otro dominio y trucos", () => {
  for (const bad of [
    "https://otro.sitio",
    "//otro.sitio/x",
    "/\\otro.sitio",
    "\\\\otro.sitio",
    "javascript:alert(1)",
    "patients",
    "/patients\n/x",
    "/a\\b",
    "",
    "   ",
    `/${"x".repeat(600)}`,
    42,
    null,
    undefined,
  ]) {
    assert.equal(safeNextPath(bad), null, String(bad))
  }
})

test("next no vuelve a las páginas del login", () => {
  assert.equal(safeNextPath("/login"), null)
  assert.equal(safeNextPath("/login/verify"), null)
  assert.equal(safeNextPath("/register/pending"), null)
  assert.equal(safeNextPath("/reset-password?token=x"), null)
  assert.equal(safeNextPath("/loginx"), "/loginx", "solo la ruta exacta o sus hijas")
})

test("link al login con la página de regreso", () => {
  assert.equal(loginUrlWithNext("/patients/abc?tab=2"), "/login?next=%2Fpatients%2Fabc%3Ftab%3D2")
  assert.equal(loginUrlWithNext("/"), "/login")
  assert.equal(loginUrlWithNext("/login"), "/login")
})

test("dispositivo y navegador legibles", () => {
  const win = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1"
  const edge = `${win} Edg/131.0`
  const tablet = "Mozilla/5.0 (Linux; Android 14; SM-X200) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36"
  assert.deepEqual(describeDevice(win), { device: "Computadora", browser: "Chrome", os: "Windows" })
  assert.deepEqual(describeDevice(iphone), { device: "Teléfono", browser: "Safari", os: "iPhone" })
  assert.equal(describeDevice(edge).browser, "Edge")
  assert.equal(describeDevice(tablet).device, "Tableta")
  assert.deepEqual(describeDevice(null), { device: "Computadora", browser: "Navegador", os: null })
})
