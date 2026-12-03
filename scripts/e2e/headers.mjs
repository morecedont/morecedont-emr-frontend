// Headers de seguridad (next.config.ts) en una página pública y en una con sesión.
import { DOCTOR, check, finish, get, jar, loginWithNewTwoFactor, resetTestAccounts, warmUp, BASE } from "./lib.mjs"

await resetTestAccounts(DOCTOR)
await warmUp("/login", "/configurar-2fa")
const { j } = await loginWithNewTwoFactor(DOCTOR)

async function headersOf(page, cookieJar = jar()) {
  const res = await fetch(BASE + page, { redirect: "manual", headers: { Cookie: cookieJar.header() } })
  return res.headers
}

for (const [label, h] of [["/login", await headersOf("/login")], ["/patients", await headersOf("/patients", j)]]) {
  const csp = h.get("content-security-policy") ?? ""
  check(`${label}: CSP con frame-ancestors 'none'`, csp.includes("frame-ancestors 'none'"))
  check(`${label}: CSP bloquea plugins y <base>`, csp.includes("object-src 'none'") && csp.includes("base-uri 'self'"))
  check(`${label}: formularios solo a la misma app`, csp.includes("form-action 'self'"))
  check(`${label}: X-Frame-Options DENY`, h.get("x-frame-options") === "DENY")
  check(`${label}: HSTS`, /max-age=\d+/.test(h.get("strict-transport-security") ?? ""))
  check(`${label}: nosniff`, h.get("x-content-type-options") === "nosniff")
  check(`${label}: Referer sin la ruta hacia otros sitios`, h.get("referrer-policy") === "strict-origin-when-cross-origin")
  check(`${label}: sin X-Powered-By`, !h.get("x-powered-by"))
}

const page = await get(j, "/patients")
check("con los headers la página sigue cargando", page.status === 200, String(page.status))

await resetTestAccounts(DOCTOR)
await finish()
