// Prueba de src/lib/client-ip.ts: npm run test:unit (node --test, sin dependencias).
import { test } from "node:test"
import assert from "node:assert/strict"
import { ipFromHeaders } from "../../src/lib/client-ip.ts"

const headers = (values: Record<string, string>) => ({
  get: (name: string) => values[name.toLowerCase()] ?? null,
})

test("Vercel: el primer valor de x-forwarded-for es el cliente", () => {
  const h = headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" })
  assert.equal(ipFromHeaders(h, { VERCEL: "1" }), "203.0.113.7")
})

test("Vercel sin x-forwarded-for usa x-real-ip", () => {
  assert.equal(ipFromHeaders(headers({ "x-real-ip": "203.0.113.8" }), { VERCEL: "1" }), "203.0.113.8")
})

test("otro hosting: un valor inventado por el cliente no cuenta", () => {
  // El cliente manda "1.2.3.4"; el balanceador agrega la IP real al final.
  const h = headers({ "x-forwarded-for": "1.2.3.4, 198.51.100.9" })
  assert.equal(ipFromHeaders(h, {}), "198.51.100.9")
})

test("otro hosting con dos proxies propios", () => {
  const h = headers({ "x-forwarded-for": "1.2.3.4, 198.51.100.9, 10.0.0.2" })
  assert.equal(ipFromHeaders(h, { TRUSTED_PROXY_HOPS: "2" }), "198.51.100.9")
})

test("más proxies configurados que valores: toma el primero", () => {
  assert.equal(ipFromHeaders(headers({ "x-forwarded-for": "198.51.100.9" }), { TRUSTED_PROXY_HOPS: "3" }), "198.51.100.9")
})

test("TRUSTED_PROXY_HOPS inválido vuelve a 1", () => {
  const h = headers({ "x-forwarded-for": "1.2.3.4, 198.51.100.9" })
  assert.equal(ipFromHeaders(h, { TRUSTED_PROXY_HOPS: "cero" }), "198.51.100.9")
  assert.equal(ipFromHeaders(h, { TRUSTED_PROXY_HOPS: "0" }), "198.51.100.9")
})

test("fuera de Vercel no se confía en x-real-ip", () => {
  assert.equal(ipFromHeaders(headers({ "x-real-ip": "1.2.3.4" }), {}), "local")
})

test("CLIENT_IP_HEADER manda sobre x-forwarded-for", () => {
  const h = headers({ "cf-connecting-ip": "203.0.113.5", "x-forwarded-for": "1.2.3.4, 10.0.0.1" })
  assert.equal(ipFromHeaders(h, { CLIENT_IP_HEADER: "CF-Connecting-IP" }), "203.0.113.5")
})

test("CLIENT_IP_HEADER configurado pero ausente sigue con x-forwarded-for", () => {
  const h = headers({ "x-forwarded-for": "1.2.3.4, 198.51.100.9" })
  assert.equal(ipFromHeaders(h, { CLIENT_IP_HEADER: "cf-connecting-ip" }), "198.51.100.9")
})

test("sin headers (desarrollo local) devuelve local", () => {
  assert.equal(ipFromHeaders(headers({}), {}), "local")
})

test("recorta valores larguísimos", () => {
  const h = headers({ "x-forwarded-for": "x".repeat(500) })
  assert.equal(ipFromHeaders(h, {}).length, 64)
})
