/** Iniciales de un nombre para un avatar: "María Fernanda Rondón" → "MF". Pura: sirve en cliente y servidor. */
export function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .map((n) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase()
}
