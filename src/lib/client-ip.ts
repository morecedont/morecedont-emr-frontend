// IP de quien llama, para el límite de intentos (lib/rate-limit.ts). Sin imports
// para poder probarla sola (scripts/unit/client-ip.test.ts).
//
// Solo se confía en lo que pone el hosting, nunca en lo que puede mandar el cliente:
// - CLIENT_IP_HEADER: si el hosting deja la IP real en un header propio (por
//   ejemplo "cf-connecting-ip" detrás de Cloudflare), se lee ese.
// - En Vercel (VERCEL=1), la plataforma reescribe x-forwarded-for: el primer valor
//   es el cliente.
// - En otro hosting, cada proxy agrega al final de x-forwarded-for la IP de quien
//   le habló, y el cliente puede inventar los primeros valores. Se cuenta desde el
//   final: TRUSTED_PROXY_HOPS es cuántos proxies propios hay adelante (1 por defecto,
//   el balanceador del hosting).
// Sin ningún dato (desarrollo local) devuelve "local".

type HeaderReader = { get(name: string): string | null }
type Env = Record<string, string | undefined>

const MAX_LENGTH = 64

function clean(value: string | null | undefined): string {
  return (value ?? "").trim().slice(0, MAX_LENGTH)
}

export function ipFromHeaders(h: HeaderReader, env: Env): string {
  const custom = env.CLIENT_IP_HEADER?.trim().toLowerCase()
  if (custom) {
    const ip = clean(h.get(custom)?.split(",")[0])
    if (ip) return ip
  }

  const chain = (h.get("x-forwarded-for") ?? "")
    .split(",")
    .map((part) => clean(part))
    .filter(Boolean)

  if (env.VERCEL === "1") {
    return chain[0] || clean(h.get("x-real-ip")) || "local"
  }

  if (chain.length === 0) return "local"
  const hops = Number.parseInt(env.TRUSTED_PROXY_HOPS ?? "1", 10)
  const trusted = Number.isFinite(hops) && hops >= 1 ? hops : 1
  return chain[Math.max(0, chain.length - trusted)]
}
