// Género del paciente. Se guarda el texto en español, igual que lo guardó
// siempre el alta. La edición usaba "male" / "female" / "other", así que en la
// base puede haber de los dos: `normalizeGender` los lleva a estos valores.
export const GENDER_OPTIONS = ["Masculino", "Femenino", "Otro", "Prefiero no decir"] as const

const GENDER_ALIASES: Record<string, string> = {
  male: "Masculino",
  m: "Masculino",
  masculino: "Masculino",
  female: "Femenino",
  f: "Femenino",
  femenino: "Femenino",
  other: "Otro",
  otro: "Otro",
  "prefiero no decir": "Prefiero no decir",
}

/** Devuelve el valor de `GENDER_OPTIONS` que corresponde; uno desconocido queda igual, para no perderlo. */
export function normalizeGender(value: string | null | undefined): string {
  const v = value?.trim() ?? ""
  if (!v) return ""
  return GENDER_ALIASES[v.toLowerCase()] ?? v
}

export const BLOOD_TYPES = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"] as const
