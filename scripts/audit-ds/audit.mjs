#!/usr/bin/env node
// Auditoría del design system (solo lectura). Recorre src/**/*.tsx y cuenta, por
// archivo, lo que se desvía de las reglas de la skill design-system y de DESIGN.md.
//
//   npm run audit:ds                    resumen por ruta y los 10 archivos más desviados
//   npm run audit:ds -- --md            el mismo reporte en markdown
//   npm run audit:ds -- --json          todo en JSON
//   node scripts/audit-ds/audit.mjs --check <archivo>
//                                       avisos de un archivo (lo usa el hook; siempre sale con 0)
//
// Sin dependencias: lee los archivos y separa los atributos de cada etiqueta respetando
// llaves y comillas. Las reglas de botones, inputs, badges y tarjetas comparan las clases
// con las recetas de la skill: son aproximadas y así se marcan en el reporte.
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..")
const SRC = path.join(ROOT, "src")

// ── Reglas ────────────────────────────────────────────────────────────────────
const CATEGORIES = {
  hex: "Hex o rgb() en clases",
  palette: "Colores de la paleta de Tailwind en vez de tokens",
  blackWhite: "bg-white, negro o blanco en vez de tokens",
  arbitrary: "Valores arbitrarios [..] (espaciado, tamaños, tipografía, radios, sombras)",
  textScale: "Tamaños de texto fuera de la escala (text-xl, text-3xl…)",
  radius: "Radios fuera de la escala (rounded-2xl, rounded-md…)",
  style: "style={{}}",
  img: "<img> nativo",
  select: "<select> nativo (va Select)",
  button: "Botones armados a mano (no siguen una variante)",
  buttonSmall: "Botones sin alto de 44 px (h-11)",
  input: "Inputs y textareas fuera de la receta",
  badge: "Badges fuera de la receta (aprox.)",
  card: "Tarjetas con fondo fuera de los tokens (aprox.)",
}
const ORDER = Object.keys(CATEGORIES)

const PALETTE = "red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|slate|gray|zinc|neutral|stone"
const COLOR_PREFIX = "bg|text|border(?:-[trblxy])?|ring|ring-offset|from|to|via|fill|stroke|outline|divide|placeholder|decoration|shadow|accent|caret"
const RE_PALETTE = new RegExp(`^(?:${COLOR_PREFIX})-(?:${PALETTE})-(?:50|[1-9]00|950)(?:/\\d+)?$`)
const RE_BW = new RegExp(`^(?:${COLOR_PREFIX})-(?:black|white)(?:/\\d+)?$`)
// Excepciones documentadas en la skill (badges de estado, sección 4) y texto blanco sobre
// botones primarios, destructivos y tarjetas oscuras.
const ALLOWED = new Set(["bg-green-100", "text-green-700", "bg-amber-100", "text-amber-700", "bg-green-500", "text-white"])
const RE_TEXT_OUT = /^text-(?:xl|3xl|6xl|7xl|8xl|9xl)$/
const RE_RADIUS_OUT = /^rounded(?:-[trbl]{1,2}|-[se][se]?)?-(?:sm|md|2xl|3xl)$/
const RE_HEX = /\[(?:#[0-9a-fA-F]{3,8}|rgba?\()/
const RE_UTILITY = /^-?(?:bg|text|border|rounded|p[xytrbl]?|m[xytrbl]?|w|h|min-[wh]|max-[wh]|size|gap|space-[xy]|flex|grid|col|row|items|justify|self|font|leading|tracking|shadow|ring|from|to|via|top|left|right|bottom|inset|z|opacity|translate|scale|rotate|overflow|truncate|hidden|block|inline|absolute|relative|fixed|sticky|transition|duration|ease|animate|cursor|select|pointer|uppercase|lowercase|capitalize|italic|underline|whitespace|break|object|aspect|divide|outline|fill|stroke|backdrop|blur|order|basis|grow|shrink|placeholder|sr-only|line-clamp|list|table|accent|caret|decoration)(?:-|$)/

// Recetas de botones de la skill (sección 3). Basta con las clases que las distinguen.
const BUTTON_VARIANTS = [
  ["from-primary", "to-primary-container"],
  ["border-primary", "text-primary"],
  ["text-secondary", "hover:bg-surface-container"],
  ["bg-error", "text-white"],
]
const TALL = /^(?:min-)?h-(?:1[1-9]|[2-9]\d)$|^size-(?:1[1-9]|[2-9]\d)$/
const ICON_BUTTON = (s) => (s.has("h-9") && s.has("w-9")) || s.has("size-9")

// ── Lectura de un archivo ─────────────────────────────────────────────────────
/**
 * Literales de texto del archivo ("…", `…` y '…' donde puede empezar un string), con su
 * posición. De un template se toma el texto fijo y, aparte, los literales que hay dentro
 * de cada ${…}: así cuentan las clases de un ternario como `${on ? "bg-…" : "…"}`.
 */
function stringLiterals(src, offset = 0) {
  const out = []
  let i = 0
  const prevSignificant = (k) => { while (k >= 0 && /\s/.test(src[k])) k--; return src[k] ?? "" }
  while (i < src.length) {
    const c = src[i], n = src[i + 1]
    if (c === "/" && n === "/") { while (i < src.length && src[i] !== "\n") i++; continue }
    if (c === "/" && n === "*") { const e = src.indexOf("*/", i + 2); i = e < 0 ? src.length : e + 2; continue }
    if (c === '"' || c === "`" || (c === "'" && /[(,=:[{?+]/.test(prevSignificant(i - 1)))) {
      const start = i
      const inner = []
      let text = ""
      i++
      while (i < src.length && src[i] !== c) {
        if (src[i] === "\\") { text += src[i + 1] ?? ""; i += 2; continue }
        if (c === "`" && src[i] === "$" && src[i + 1] === "{") {
          let depth = 1; i += 2
          const exprStart = i
          while (i < src.length && depth > 0) { if (src[i] === "{") depth++; else if (src[i] === "}") depth--; i++ }
          inner.push(...stringLiterals(src.slice(exprStart, i - 1), offset + exprStart))
          text += " "
          continue
        }
        if (c !== "`" && src[i] === "\n") break
        text += src[i]; i++
      }
      i++
      out.push({ text, index: offset + start }, ...inner)
      continue
    }
    i++
  }
  return out
}

/** El archivo con los comentarios cambiados por espacios (mismas posiciones y líneas). */
function withoutComments(src) {
  const out = src.split("")
  let i = 0
  const NL = "\n"
  const blank = (a, b) => { for (let k = a; k < b; k++) if (out[k] !== NL) out[k] = " " }
  while (i < src.length) {
    const c = src[i], n = src[i + 1]
    if (c === "/" && n === "/") { const e = src.indexOf(NL, i); const end = e < 0 ? src.length : e; blank(i, end); i = end; continue }
    if (c === "/" && n === "*") { const e = src.indexOf("*/", i + 2); const end = e < 0 ? src.length : e + 2; blank(i, end); i = end; continue }
    if (c === '"' || c === "`" || c === "'") {
      // Solo para saltar el string: si es un apóstrofo de texto JSX, corta en el fin de línea.
      i++
      while (i < src.length && src[i] !== c && !(c !== "`" && src[i] === NL)) i += src[i] === "\\" ? 2 : 1
      i++
      continue
    }
    i++
  }
  return out.join("")
}

const tokensOf = (text) => text.split(/\s+/).filter(Boolean)
/** Utilidad sin variantes (hover:, md:, !): lo que va después del último ":" fuera de corchetes. */
function baseUtility(token) {
  let depth = 0, cut = 0
  for (let k = 0; k < token.length; k++) {
    if (token[k] === "[") depth++
    else if (token[k] === "]") depth--
    else if (token[k] === ":" && depth === 0) cut = k + 1
  }
  return token.slice(cut).replace(/^!|!$/g, "")
}
const looksLikeClasses = (text) => {
  const t = tokensOf(text)
  return t.length > 0 && t.some((x) => RE_UTILITY.test(baseUtility(x))) && t.every((x) => /^[!\w:\-[\]#.\/%()&>~*@,+=]+$/.test(x))
}

/** Etiquetas JSX de interés con sus atributos crudos (respeta llaves, comillas y "=>"). */
function tags(src, names) {
  const out = []
  const re = new RegExp(`<(${names.join("|")})(?=[\\s/>])`, "g")
  let m
  while ((m = re.exec(src))) {
    let i = m.index + m[0].length, depth = 0, quote = null
    const start = i
    for (; i < src.length; i++) {
      const c = src[i]
      if (quote) { if (c === "\\") { i++; continue } if (c === quote) quote = null; continue }
      if (c === '"' || c === "'" || c === "`") { quote = c; continue }
      if (c === "{") depth++
      else if (c === "}") depth--
      else if (c === ">" && depth === 0 && src[i - 1] !== "=") break
    }
    out.push({ name: m[1], attrs: src.slice(start, i), index: m.index })
  }
  return out
}

/** Texto de className de una etiqueta: literal, template o expresión; resuelve `const X = "…"`. */
function classNameOf(attrs, src) {
  const m = /className=/.exec(attrs)
  if (!m) return null
  const rest = attrs.slice(m.index + m[0].length)
  if (rest[0] === '"') return rest.slice(1, rest.indexOf('"', 1))
  if (rest[0] !== "{") return null
  let depth = 0, k = 0
  for (; k < rest.length; k++) { if (rest[k] === "{") depth++; else if (rest[k] === "}" && --depth === 0) break }
  const expr = rest.slice(1, k).trim()
  const literals = stringLiterals(expr).map((l) => l.text)
  // Identificadores sueltos (inputCls, `${base} …`): se busca su definición en el archivo.
  for (const id of expr.match(/\b[A-Za-z_]\w*\b/g) ?? []) {
    const def = new RegExp(`(?:const|let)\\s+${id}\\s*=\\s*(["\`])([\\s\\S]*?)\\1`).exec(src)
    if (def) literals.push(def[2].replace(/\$\{[^}]*\}/g, " "))
  }
  return literals.length ? literals.join(" ") : ""
}

function lineOf(src, index) {
  let line = 1
  for (let k = 0; k < index && k < src.length; k++) if (src[k] === "\n") line++
  return line
}

/** Hallazgos de un archivo: [{ category, line, detail }]. */
export function auditSource(original) {
  const src = withoutComments(original)
  const found = []
  const add = (category, index, detail) => found.push({ category, line: lineOf(src, index), detail })

  for (const lit of stringLiterals(src)) {
    if (!looksLikeClasses(lit.text)) continue
    const icon = /material-symbols/.test(lit.text)
    for (const token of tokensOf(lit.text)) {
      const u = baseUtility(token)
      if (RE_HEX.test(u)) add("hex", lit.index, token)
      else if (ALLOWED.has(u.replace(/\/\d+$/, "")) || u === "scale-[0.98]") continue
      else if (RE_PALETTE.test(u)) add("palette", lit.index, token)
      else if (RE_BW.test(u)) add("blackWhite", lit.index, token)
      else if (u.includes("[") && !(icon && /^text-\[\d+px\]$/.test(u))) add("arbitrary", lit.index, token)
      else if (RE_TEXT_OUT.test(u)) add("textScale", lit.index, token)
      else if (RE_RADIUS_OUT.test(u)) add("radius", lit.index, token)
    }
  }

  for (const m of src.matchAll(/style=\{\{/g)) add("style", m.index, "style={{}}")

  for (const t of tags(src, ["button", "input", "textarea", "select", "img", "span", "div", "section", "article"])) {
    const cls = classNameOf(t.attrs, src)
    const set = new Set(tokensOf(cls ?? "").map(baseUtility))
    const raw = new Set(tokensOf(cls ?? ""))
    const has = (x) => set.has(x) || raw.has(x)
    if (t.name === "img") { add("img", t.index, "<img>"); continue }
    if (t.name === "select") { add("select", t.index, "<select>"); continue }
    if (t.name === "button") {
      if (!cls) continue // sin clases o dinámicas: no se puede juzgar
      const variant = BUTTON_VARIANTS.some((keys) => keys.every(has)) || ICON_BUTTON(set)
      if (!variant) add("button", t.index, cls.trim().slice(0, 90))
      if (![...set].some((x) => TALL.test(x)) && !ICON_BUTTON(set)) add("buttonSmall", t.index, cls.trim().slice(0, 90))
      continue
    }
    if (t.name === "input" || t.name === "textarea") {
      const type = /type=["{]?["']?(\w+)/.exec(t.attrs)?.[1]
      if (["checkbox", "radio", "hidden", "range", "file", "color"].includes(type)) continue
      if (cls === null) continue
      const missing = ["text-base", "bg-surface-container-lowest", "rounded-lg"].filter((x) => !has(x))
      if (missing.length) add("input", t.index, `falta ${missing.join(", ")}`)
      continue
    }
    if (!cls) continue
    // Badge de estado: pastilla con texto chico y fondo. Los contadores (alto fijo) no cuentan.
    if (t.name === "span" && has("rounded-full") && ![...set].some((x) => /^(?:h|min-w|size)-\d/.test(x)) && [...set].some((x) => /^px-/.test(x)) && [...set].some((x) => /^bg-/.test(x)) && [...set].some((x) => /^text-(?:xs|\[\d+px\])$/.test(x))) {
      const recipe = ["text-xs", "font-bold", "uppercase", "tracking-wider", "px-3", "py-1"].every(has)
      if (!recipe) add("badge", t.index, cls.trim().slice(0, 90))
      continue
    }
    if (["div", "section", "article"].includes(t.name)) {
      // Tarjeta: contenedor redondeado, con fondo y padding. Se desvía si el fondo no es un
      // token (bg-white, paleta de Tailwind o hex); el radio lo cuenta su propia regla.
      const radius = [...set].find((x) => /^rounded-(?:lg|xl|2xl|3xl)$/.test(x))
      const bg = [...set].find((x) => /^bg-/.test(x) && !/^bg-(?:gradient|opacity|clip|fixed|cover|center|no-repeat)/.test(x))
      const padded = [...set].some((x) => /^p-\d/.test(x))
      if (!radius || !bg || !padded) continue
      if (RE_BW.test(bg) || RE_PALETTE.test(bg) || RE_HEX.test(bg)) add("card", t.index, `${bg} ${radius}`)
    }
  }
  return found
}

/** Líneas de los <input>/<textarea> de texto sin text-base (regla dura del hook: zoom en iOS). */
export function inputsWithoutTextBase(original) {
  const src = withoutComments(original)
  const lines = []
  for (const t of tags(src, ["input", "textarea"])) {
    const type = /type=["{]?["']?(\w+)/.exec(t.attrs)?.[1]
    if (["checkbox", "radio", "hidden", "range", "file", "color", "submit", "button"].includes(type)) continue
    const cls = classNameOf(t.attrs, src)
    if (cls === null) continue // sin className: estilo heredado o componente, no se puede juzgar
    if (!tokensOf(cls).some((x) => baseUtility(x) === "text-base")) lines.push(lineOf(src, t.index))
  }
  return lines
}

// ── Rutas ─────────────────────────────────────────────────────────────────────
/** Ruta o grupo al que pertenece un archivo de src/. */
function routeOf(rel) {
  const parts = rel.split("/")
  if (parts[0] === "components") return "Componentes compartidos"
  if (parts[0] !== "app") return parts.slice(0, -1).join("/") || rel
  const segs = []
  for (const p of parts.slice(1, -1)) {
    if (["components", "steps", "tabs", "_components"].includes(p)) break
    if (/^\(.*\)$/.test(p)) { if (p === "(dashboard)" && segs.length === 0 && parts[2] === "components") return "Marco del dashboard (menú y barra)"; continue }
    segs.push(p)
  }
  return "/" + segs.join("/")
}

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name)
    return e.isDirectory() ? walk(full) : e.name.endsWith(".tsx") ? [full] : []
  })
}

function auditAll() {
  const files = walk(SRC).sort()
  return files.map((full) => {
    const rel = path.relative(SRC, full).split(path.sep).join("/")
    const findings = auditSource(fs.readFileSync(full, "utf8"))
    const counts = Object.fromEntries(ORDER.map((c) => [c, findings.filter((f) => f.category === c).length]))
    return { file: `src/${rel}`, route: routeOf(rel), total: findings.length, counts, findings }
  })
}

// ── Salidas ───────────────────────────────────────────────────────────────────
function summarize(results) {
  const totals = Object.fromEntries(ORDER.map((c) => [c, results.reduce((s, r) => s + r.counts[c], 0)]))
  const routes = new Map()
  for (const r of results) {
    const g = routes.get(r.route) ?? { route: r.route, files: 0, clean: 0, total: 0, counts: Object.fromEntries(ORDER.map((c) => [c, 0])) }
    g.files++; if (r.total === 0) g.clean++; g.total += r.total
    for (const c of ORDER) g.counts[c] += r.counts[c]
    routes.set(r.route, g)
  }
  const byRoute = [...routes.values()].sort((a, b) => b.total - a.total || a.route.localeCompare(b.route))
  const top = [...results].sort((a, b) => b.total - a.total || a.file.localeCompare(b.file)).slice(0, 10)
  const total = results.reduce((s, r) => s + r.total, 0)
  return { files: results.length, cleanFiles: results.filter((r) => r.total === 0).length, total, totals, byRoute, top }
}

const short = (c) => ({ hex: "hex", palette: "paleta", blackWhite: "b/n", arbitrary: "arbitr.", textScale: "texto", radius: "radio", style: "style", img: "img", select: "select", button: "botón", buttonSmall: "<44px", input: "input", badge: "badge", card: "tarjeta" })[c]

function markdown(results) {
  const s = summarize(results)
  const L = []
  L.push(`Archivos revisados: ${s.files} (\`src/**/*.tsx\`). Sin desvíos: ${s.cleanFiles}. Desvíos en total: ${s.total}.`, "")
  L.push("| Regla | Desvíos |", "|---|---:|")
  for (const c of ORDER) L.push(`| ${CATEGORIES[c]} | ${s.totals[c]} |`)
  L.push("", "### Por ruta", "", `| Ruta | Archivos | Sin desvíos | Desvíos | ${ORDER.map(short).join(" | ")} |`, `|---|---:|---:|---:|${ORDER.map(() => "---:").join("|")}|`)
  for (const g of s.byRoute) L.push(`| \`${g.route}\` | ${g.files} | ${g.clean} | ${g.total} | ${ORDER.map((c) => g.counts[c] || "").join(" | ")} |`)
  L.push("", "### Los 10 archivos más desviados", "", "| # | Archivo | Desvíos | Lo que más pesa |", "|---:|---|---:|---|")
  s.top.forEach((r, i) => {
    const main = ORDER.filter((c) => r.counts[c]).sort((a, b) => r.counts[b] - r.counts[a]).slice(0, 3).map((c) => `${short(c)} ${r.counts[c]}`).join(", ")
    L.push(`| ${i + 1} | \`${r.file}\` | ${r.total} | ${main} |`)
  })
  L.push("", "### Ejemplos por regla", "")
  for (const c of ORDER) {
    const ex = results.flatMap((r) => r.findings.filter((f) => f.category === c).map((f) => ({ ...f, file: r.file })))
    if (!ex.length) continue
    const seen = new Set()
    const picks = ex.filter((f) => (seen.has(f.detail) ? false : seen.add(f.detail))).slice(0, 4)
    L.push(`- **${CATEGORIES[c]}** (${ex.length}): ${picks.map((f) => `\`${f.detail.replace(/`/g, "'")}\` (${f.file.replace(/^src\//, "")}:${f.line})`).join("; ")}`)
  }
  return L.join("\n")
}

function text(results) {
  const s = summarize(results)
  const pad = (v, n) => String(v).padStart(n)
  const L = [`Archivos: ${s.files} · sin desvíos: ${s.cleanFiles} · desvíos: ${s.total}`, ""]
  for (const c of ORDER) L.push(`${pad(s.totals[c], 5)}  ${CATEGORIES[c]}`)
  L.push("", "Por ruta:")
  for (const g of s.byRoute) L.push(`${pad(g.total, 5)}  ${g.route}  (${g.files} archivos, ${g.clean} sin desvíos)`)
  L.push("", "Los 10 archivos más desviados:")
  s.top.forEach((r) => L.push(`${pad(r.total, 5)}  ${r.file}`))
  return L.join("\n")
}

// ── CLI ───────────────────────────────────────────────────────────────────────
// En Windows, Git Bash puede pasar rutas como /c/Users/…: se pasan a C:/Users/….
const args = process.argv.slice(2).map((a) =>
  process.platform === "win32" && /^\/[a-zA-Z]\//.test(a) ? `${a[1]}:${a.slice(2)}` : a,
)
if (args[0] === "--check") {
  // Modo hook: avisos de un archivo. Nunca bloquea (sale siempre con 0).
  try {
    const file = args[1]
    if (file && /\.tsx$/.test(file) && fs.existsSync(file)) {
      const found = auditSource(fs.readFileSync(file, "utf8"))
      for (const c of ORDER) {
        const f = found.filter((x) => x.category === c)
        if (!f.length) continue
        const lines = [...new Set(f.map((x) => x.line))].slice(0, 5).join(", ")
        console.log(`⚠️  Design system: ${CATEGORIES[c]}: ${f.length} (líneas ${lines}${f.length > 5 ? ", …" : ""}).`)
      }
    }
  } catch { /* un aviso que falla no frena la edición */ }
  process.exit(0)
} else if (args[0] === "--inputs-without-text-base") {
  // Modo hook, regla dura: imprime las líneas de los inputs sin text-base (vacío si no hay).
  const file = args[1]
  if (file && fs.existsSync(file)) {
    const lines = inputsWithoutTextBase(fs.readFileSync(file, "utf8"))
    if (lines.length) console.log(lines.join(", "))
  }
  process.exit(0)
} else if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const results = auditAll()
  if (args.includes("--json")) console.log(JSON.stringify({ summary: summarize(results), files: results }, null, 2))
  else if (args.includes("--md")) console.log(markdown(results))
  else console.log(text(results))
}
