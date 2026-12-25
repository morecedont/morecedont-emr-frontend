// Reglas del plan de tratamiento cuando lo escriben varios doctores.
// Puro y sin imports: se prueba en scripts/unit/treatment-plan-rules.test.ts.
//
// Cada doctor guarda solo sus tratamientos (created_by) y no toca los de los demás.
// El número de ítem es único por historia (índice treatment_items
// (medical_history_id, item_number)) y va de 1 a 33 (check de la base).

export const MAX_ITEM_NUMBER = 33

/**
 * Números para `count` tratamientos nuevos de un doctor: los más bajos que no usan
 * los tratamientos de los demás, en orden. null si no alcanzan (más de 33 en total).
 */
export function assignItemNumbers(count: number, usedByOthers: number[]): number[] | null {
  const used = new Set(usedByOthers)
  const numbers: number[] = []
  for (let n = 1; n <= MAX_ITEM_NUMBER && numbers.length < count; n++) {
    if (!used.has(n)) numbers.push(n)
  }
  return numbers.length === count ? numbers : null
}
