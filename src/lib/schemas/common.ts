// Piezas comunes de los esquemas de entrada de las Server Actions (zod). Puro: sin
// imports del proyecto, para probarlo con node --test (scripts/unit/schemas-*.test.ts).
//
// Una Server Action se puede llamar con un POST armado a mano: lo que dice el tipo de
// TypeScript no se cumple solo. Cada action que recibe un objeto lo pasa por su
// esquema antes de tocar la base, y si no cumple devuelve { error } con un mensaje
// que se puede mostrar en pantalla.
import { z } from "zod"

// Topes de largo. Son amplios a propósito: el uso normal nunca llega, así que los
// formularios no necesitan maxLength. Cortan los envíos armados a mano.
export const TEXT_LONG = 10_000 // observaciones, diagnósticos, notas
export const TEXT_SHORT = 500 // descripciones, actividades, nombres de cosas
export const TEXT_TINY = 60 // códigos, unidades, opciones cortas

// Dinero: Decimal(12,2) en la base. Mediciones: Decimal(5,2).
export const MONEY_MAX = 999_999_999.99
export const MEASURE_MAX = 999.99

/** Texto con tope. Vacío vale (el formulario manda "" en lo que no se llenó). */
export const text = (max: number) => z.string().max(max)

/** Texto con tope que también puede llegar null. */
export const nullableText = (max: number) => text(max).nullable()

/** Opción de una lista. "" y null quedan null (opción sin elegir). */
export function optionalEnum<const T extends readonly [string, ...string[]]>(values: T) {
  return z.preprocess((v) => (v === "" || v === undefined ? null : v), z.enum(values).nullable())
}

/** Fecha AAAA-MM-DD que existe en el calendario. */
export const isoDate = z.string().refine((value) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value)
}, "fecha")

/** Fecha AAAA-MM-DD o vacío (fila sin fecha, que el servidor después descarta). */
export const isoDateOrEmpty = z.union([z.literal(""), isoDate])

/** Monto en dinero: número, sin negativos, con el tope de Decimal(12,2). */
export const money = z.number().finite().min(0).max(MONEY_MAX)

/** Medición en mm (Decimal(5,2)), o null. */
export const measure = z.number().finite().min(0).max(MEASURE_MAX).nullable()

/**
 * Pieza dental en notación FDI: cuadrantes 1 a 4 (permanentes, piezas 1 a 8) y 5 a 8
 * (temporales, piezas 1 a 5). Ej.: 11, 48, 55, 85.
 */
export const toothNumber = z.number().int().refine((n) => {
  const quadrant = Math.floor(n / 10)
  const tooth = n % 10
  if (quadrant >= 1 && quadrant <= 4) return tooth >= 1 && tooth <= 8
  if (quadrant >= 5 && quadrant <= 8) return tooth >= 1 && tooth <= 5
  return false
}, "pieza")

type Labels = Record<string, string>

/** Nombre del campo para el mensaje: el último tramo de texto de la ruta. */
function fieldLabel(path: PropertyKey[], labels: Labels): string {
  for (let i = path.length - 1; i >= 0; i--) {
    const key = path[i]
    if (typeof key === "string" && labels[key]) return labels[key]
  }
  return "marcado"
}

/** Mensaje en español para el primer problema que encontró zod. */
export function describeIssue(issue: z.core.$ZodIssue, labels: Labels): string {
  const field = fieldLabel(issue.path, labels)
  if (issue.code === "too_big" && issue.origin === "string") {
    return `El campo ${field} puede tener hasta ${Number(issue.maximum).toLocaleString("es")} caracteres.`
  }
  if (issue.code === "too_big" && issue.origin === "array") {
    return `El campo ${field} tiene más filas de las permitidas (${issue.maximum}).`
  }
  if (issue.code === "too_small" && issue.origin === "string") return `Completa el campo ${field}.`
  if (issue.code === "invalid_value") return `Revisa el campo ${field}: tiene una opción que no existe.`
  if (issue.code === "custom" && issue.message === "fecha") return `Revisa el campo ${field}: la fecha no es válida.`
  if (issue.code === "custom" && issue.message === "pieza") return `Revisa el campo ${field}: el número de pieza no es válido.`
  if (issue.code === "too_small" || issue.code === "too_big") return `Revisa el campo ${field}: está fuera del rango permitido.`
  return `Revisa el campo ${field}.`
}

/**
 * Valida la entrada de una action. Devuelve los datos limpios (sin claves de más) o
 * un error listo para mostrar.
 */
export function parseInput<S extends z.ZodType>(
  schema: S,
  input: unknown,
  labels: Labels
): { data: z.output<S> } | { error: string } {
  const result = schema.safeParse(input)
  if (result.success) return { data: result.data }
  return { error: `No se pudo guardar. ${describeIssue(result.error.issues[0], labels)}` }
}
