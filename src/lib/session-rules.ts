// Reglas puras de la duración de la sesión y del regreso después del login.
// Sin imports de servidor: las usan lib/auth.ts, lib/session.ts, proxy.ts y las
// pruebas unitarias (scripts/unit/session-rules.test.ts).

/** La sesión se cierra después de 1 hora sin uso. */
export const SESSION_IDLE_SECONDS = 60 * 60
/** Cada cuánto se renueva la hora sin uso (no se escribe en la base en cada pedido). */
export const SESSION_REFRESH_SECONDS = 5 * 60
/** Aunque se use, la sesión dura como mucho 12 horas desde el login. */
export const SESSION_MAX_AGE_SECONDS = 12 * 60 * 60
/** "Confiar en este dispositivo" salta el código 2FA (no la contraseña) durante 7 días. */
export const TRUSTED_DEVICE_SECONDS = 7 * 24 * 60 * 60

/** ¿La sesión pasó el tope de 12 horas desde que se inició? */
export function isPastMaxAge(createdAt: Date | string, now: Date = new Date()): boolean {
  const created = new Date(createdAt).getTime()
  if (Number.isNaN(created)) return true
  return now.getTime() - created >= SESSION_MAX_AGE_SECONDS * 1000
}

/** ¿Toca renovar la hora sin uso? Solo si la última renovación fue hace más de 5 minutos. */
export function needsIdleRefresh(updatedAt: Date | string, now: Date = new Date()): boolean {
  const updated = new Date(updatedAt).getTime()
  if (Number.isNaN(updated)) return true
  return now.getTime() - updated >= SESSION_REFRESH_SECONDS * 1000
}

// Páginas a las que no tiene sentido volver después de entrar: las del login, el
// registro y la recuperación de contraseña.
const AUTH_PATHS = ["/login", "/register", "/forgot-password", "/reset-password", "/configurar-2fa"]

/**
 * La página a la que vuelve el login (`?next=`), o null. Solo una ruta interna:
 * empieza con una sola "/", sin "//" ni "\" (que el navegador lee como otro
 * dominio), sin caracteres de control y sin esquema. Nunca una página del login.
 */
export function safeNextPath(raw: unknown): string | null {
  if (typeof raw !== "string") return null
  const value = raw.trim()
  if (value.length === 0 || value.length > 512) return null
  if (!value.startsWith("/") || value.startsWith("//") || value.startsWith("/\\")) return null
  if (/[\u0000-\u001f\u007f\\]/.test(value)) return null
  let url: URL
  try {
    url = new URL(value, "http://interno.invalid")
  } catch {
    return null
  }
  if (url.origin !== "http://interno.invalid") return null
  const path = url.pathname
  if (AUTH_PATHS.some((p) => path === p || path.startsWith(`${p}/`))) return null
  return `${path}${url.search}${url.hash}`
}

/** El link al login que vuelve a `path` después de entrar. */
export function loginUrlWithNext(path: string): string {
  const next = safeNextPath(path)
  return next && next !== "/" ? `/login?next=${encodeURIComponent(next)}` : "/login"
}

export type SessionDevice = {
  /** "Computadora", "Teléfono" o "Tableta". */
  device: string
  /** "Chrome", "Safari", "Firefox", "Edge", "Opera" o "Navegador". */
  browser: string
  /** "Windows", "macOS", "iPhone", "iPad", "Android", "Linux" o null. */
  os: string | null
}

/** Dispositivo y navegador legibles a partir del user agent (para "Sesiones abiertas"). */
export function describeDevice(userAgent: string | null | undefined): SessionDevice {
  const ua = userAgent ?? ""
  const os = /iPad/.test(ua)
    ? "iPad"
    : /iPhone|iPod/.test(ua)
      ? "iPhone"
      : /Android/.test(ua)
        ? "Android"
        : /Windows/.test(ua)
          ? "Windows"
          : /Mac OS X|Macintosh/.test(ua)
            ? "macOS"
            : /Linux/.test(ua)
              ? "Linux"
              : null
  const device =
    os === "iPad" || (os === "Android" && !/Mobile/.test(ua))
      ? "Tableta"
      : os === "iPhone" || os === "Android" || /Mobile/.test(ua)
        ? "Teléfono"
        : "Computadora"
  const browser = /Edg\//.test(ua)
    ? "Edge"
    : /OPR\/|Opera/.test(ua)
      ? "Opera"
      : /Firefox\/|FxiOS/.test(ua)
        ? "Firefox"
        : /Chrome\/|CriOS/.test(ua)
          ? "Chrome"
          : /Safari\//.test(ua)
            ? "Safari"
            : "Navegador"
  return { device, browser, os }
}
