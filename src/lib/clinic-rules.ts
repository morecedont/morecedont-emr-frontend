// Reglas de las clínicas, sin base ni Next: se prueban en scripts/unit/clinic-rules.test.ts.
//
// Cada doctor registra sus propias clínicas (clinics.created_by) y solo ve, elige,
// edita y elimina las suyas. Una clínica no se comparte entre doctores: lo único que
// se comparte es un paciente ("Dar acceso").

export const CLINIC_NAME_MIN = 3
export const CLINIC_NAME_MAX = 120
export const CLINIC_ADDRESS_MAX = 240
export const CLINIC_PHONE_MIN_DIGITS = 7

export const CLINIC_ERRORS = {
  name: "Escribe el nombre de la clínica (3 letras o más).",
  nameTooLong: "El nombre de la clínica es demasiado largo.",
  addressTooLong: "La dirección es demasiado larga.",
  phone: "Escribe un teléfono de 7 dígitos o más.",
  duplicate: "Ya tienes una clínica con ese nombre.",
} as const

/** Nombre como se guarda: sin espacios al principio ni al final, ni repetidos. */
export function normalizeClinicName(name: string): string {
  return (name ?? "").trim().replace(/\s+/g, " ")
}

/** Clave para comparar nombres del mismo doctor: sin mayúsculas ni espacios de más. */
export function clinicNameKey(name: string): string {
  return normalizeClinicName(name).toLocaleLowerCase("es")
}

export type ClinicInput = { name: string; address?: string | null; phone?: string | null }
export type CleanClinic = { name: string; address: string | null; phone: string | null }

/** Valida y limpia los datos de una clínica. Devuelve el primer error, o los datos listos para guardar. */
export function cleanClinicInput(input: ClinicInput): { error: string } | { data: CleanClinic } {
  const name = normalizeClinicName(input?.name ?? "")
  if (name.length < CLINIC_NAME_MIN) return { error: CLINIC_ERRORS.name }
  if (name.length > CLINIC_NAME_MAX) return { error: CLINIC_ERRORS.nameTooLong }

  const address = (input.address ?? "").trim().replace(/\s+/g, " ")
  if (address.length > CLINIC_ADDRESS_MAX) return { error: CLINIC_ERRORS.addressTooLong }

  const phone = (input.phone ?? "").trim().replace(/\s+/g, " ")
  const digits = phone.replace(/\D/g, "")
  if (phone && (digits.length < CLINIC_PHONE_MIN_DIGITS || digits.length > 15 || !/^[+\d\s().-]+$/.test(phone))) {
    return { error: CLINIC_ERRORS.phone }
  }

  return { data: { name, address: address || null, phone: phone || null } }
}

/** ¿Ya tiene el doctor otra clínica con ese nombre? `exceptId` es la que se está editando. */
export function isDuplicateClinicName(
  name: string,
  own: { id: string; name: string }[],
  exceptId?: string
): boolean {
  const key = clinicNameKey(name)
  return own.some((c) => c.id !== exceptId && clinicNameKey(c.name) === key)
}

/**
 * Una clínica se puede eliminar solo si ninguna historia ni ninguna cita la usa
 * (pasadas, canceladas o próximas): se quedarían sin clínica, y en la base las citas
 * se borrarían en cascada.
 */
export function clinicDeleteBlock(histories: number, appointments: number): string | null {
  if (!histories && !appointments) return null
  const parts = [
    histories ? `${histories} ${histories === 1 ? "historia" : "historias"}` : "",
    appointments ? `${appointments} ${appointments === 1 ? "cita" : "citas"}` : "",
  ].filter(Boolean)
  return `No puedes eliminar esta clínica: tiene ${parts.join(" y ")} que la usan. Solo se puede eliminar una clínica que no tenga historias ni citas.`
}
