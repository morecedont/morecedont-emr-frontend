// Reglas del formulario del paciente (Nuevo y Editar). Puro, sin imports: lo usan
// el navegador, las Server Actions y `npm run test:unit`.
//
// El teléfono y el correo se validan con sus propias utilidades (phone-countries,
// patient-email); quien llama pasa el resultado.

export type PatientFormData = {
  fullName: string
  idNumber: string
  dateOfBirth: string
  gender: string
  /** "" = Desconocido. */
  bloodType: string
  occupation: string
  /** Formato internacional (+584121234567) o el texto viejo guardado. */
  phone: string
  email: string
  noEmail: boolean
  address: string
  emergencyName: string
  emergencyRelation: string
  emergencyPhone: string
}

export const EMPTY_PATIENT_FORM: PatientFormData = {
  fullName: "",
  idNumber: "",
  dateOfBirth: "",
  gender: "",
  bloodType: "",
  occupation: "",
  phone: "",
  email: "",
  noEmail: false,
  address: "",
  emergencyName: "",
  emergencyRelation: "",
  emergencyPhone: "",
}

export type PatientField = Exclude<keyof PatientFormData, "noEmail">
export type PatientFormErrors = Partial<Record<PatientField, string>>
export type PatientSection = 1 | 2 | 3

export const SECTION_FIELDS: Record<PatientSection, PatientField[]> = {
  1: ["fullName", "idNumber", "dateOfBirth", "gender", "bloodType", "occupation"],
  2: ["phone", "email", "address"],
  3: ["emergencyName", "emergencyRelation", "emergencyPhone"],
}

/** Orden en pantalla: el foco va al primer campo con error. */
export const FIELD_ORDER: PatientField[] = [...SECTION_FIELDS[1], ...SECTION_FIELDS[2], ...SECTION_FIELDS[3]]

const LABELS: Record<PatientField, string> = {
  fullName: "Nombre completo",
  idNumber: "Cédula",
  dateOfBirth: "Fecha de nacimiento",
  gender: "Identidad de género",
  bloodType: "Tipo de sangre",
  occupation: "Ocupación",
  phone: "Teléfono",
  email: "Correo electrónico",
  address: "Dirección",
  emergencyName: "Nombre del contacto",
  emergencyRelation: "Parentesco",
  emergencyPhone: "Teléfono del contacto",
}

const MAX_LENGTH: Record<PatientField, number> = {
  fullName: 200,
  idNumber: 40,
  dateOfBirth: 10,
  gender: 40,
  bloodType: 3,
  occupation: 200,
  phone: 40,
  email: 254,
  address: 500,
  emergencyName: 200,
  emergencyRelation: 100,
  emergencyPhone: 40,
}

/**
 * Lo que llega a una Server Action puede ser cualquier cosa: solo pasa un objeto
 * con todos los campos del tipo correcto. Devuelve los textos recortados, o null.
 */
export function readPatientForm(input: unknown): PatientFormData | null {
  if (!input || typeof input !== "object") return null
  const raw = input as Record<string, unknown>
  if (typeof raw.noEmail !== "boolean") return null
  const data = { ...EMPTY_PATIENT_FORM, noEmail: raw.noEmail }
  for (const field of FIELD_ORDER) {
    const value = raw[field]
    if (typeof value !== "string" || value.length > MAX_LENGTH[field]) return null
    data[field] = value.trim()
  }
  return data
}

export function validatePatientForm(
  data: PatientFormData,
  check: { phoneDigits: number; emailOk: boolean; today: string },
): PatientFormErrors {
  const errors: PatientFormErrors = {}
  if (data.fullName.trim().length < 3) errors.fullName = "Escribe el nombre completo (3 letras o más)."
  if (data.dateOfBirth) {
    const date = new Date(`${data.dateOfBirth}T00:00:00Z`)
    const real = !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === data.dateOfBirth
    if (!real || data.dateOfBirth > check.today) errors.dateOfBirth = "Elige una fecha que no sea futura."
  }
  if (check.phoneDigits < 7) errors.phone = "Escribe un teléfono de 7 dígitos o más."
  if (!check.emailOk) errors.email = 'Escribe un correo válido o marca "No tiene correo".'
  return errors
}

/** La cédula se compara solo por sus números: "V-12.345.678" = "v12345678". */
export function idDigits(idNumber: string | null | undefined): string {
  return (idNumber ?? "").replace(/\D/g, "")
}

export function findSameId<T extends { id: string; id_number: string | null }>(
  patients: T[],
  idNumber: string,
  excludeId?: string,
): T | null {
  const digits = idDigits(idNumber)
  if (!digits) return null
  return patients.find((p) => p.id !== excludeId && idDigits(p.id_number) === digits) ?? null
}

function isFilled(data: PatientFormData, field: PatientField): boolean {
  if (field === "email" && data.noEmail) return true
  return data[field].trim() !== ""
}

/** "Completo", "2 de 6 datos" o "Sin registrar". */
export function sectionStatus(data: PatientFormData, section: PatientSection): { complete: boolean; label: string } {
  const fields = SECTION_FIELDS[section]
  const n = fields.filter((f) => isFilled(data, f)).length
  if (n === fields.length) return { complete: true, label: "Completo" }
  return { complete: false, label: n ? `${n} de ${fields.length} datos` : "Sin registrar" }
}

/** Campos distintos de como estaban al abrir. "No tiene correo" cuenta como cambio del correo. */
export function changedFields(initial: PatientFormData, data: PatientFormData): PatientField[] {
  return FIELD_ORDER.filter((field) => {
    if (field === "email" && initial.noEmail !== data.noEmail) return true
    return initial[field].trim() !== data[field].trim()
  })
}

export function changesLabel(count: number): string {
  return count === 1 ? "1 cambio" : `${count} cambios`
}

/** "Ocupación, Dirección y Teléfono". */
export function fieldList(fields: PatientField[]): string {
  const names = fields.map((f) => LABELS[f])
  if (names.length < 2) return names[0] ?? ""
  return `${names.slice(0, -1).join(", ")} y ${names[names.length - 1]}`
}

export function ageLabel(age: number | null): string | null {
  if (age === null) return null
  return age === 1 ? "Tiene 1 año" : `Tiene ${age} años`
}
