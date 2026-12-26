// Esquemas de entrada de la ficha del paciente y de las citas. Puro (ver common.ts).
// Validan la forma y el largo; las reglas de negocio (correo, hora de la cita,
// clínica propia) siguen en su lugar: patient-email.ts, appointment-rules.ts y
// clinic-access.ts.
import { z } from "zod"
import type { currency_type } from "@prisma/client"
import { TEXT_LONG, TEXT_SHORT, TEXT_TINY, isoDateOrEmpty, nullableText, optionalEnum, text } from "./common.ts"

type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
const same = <T extends true>(): T | undefined => undefined

export const CURRENCIES = ["USD", "VES", "EUR"] as const
same<Same<(typeof CURRENCIES)[number], currency_type>>()

/** Id de la base (UUID). */
export const id = z.guid()
/** Id o vacío (p. ej. "sin clínica"). */
export const idOrEmpty = z.union([z.literal(""), id])

const NAME = 200
const PHONE = 40
const EMAIL = 254

// ─── Ficha del paciente ───────────────────────────────────────────────────────
export const personalDataSchema = z.object({
  fullName: text(NAME).trim().min(1),
  idNumber: text(TEXT_TINY),
  dateOfBirth: isoDateOrEmpty,
  gender: text(TEXT_TINY),
  bloodType: text(TEXT_TINY),
  occupation: text(TEXT_SHORT),
  phone: text(PHONE),
  email: text(EMAIL),
  noEmail: z.boolean(),
  address: text(TEXT_SHORT),
})

/** Editar la ficha: los mismos campos que el alta. */
export const patientUpdateSchema = personalDataSchema

export const emergencyDataSchema = z.object({
  emergencyContact: text(NAME),
  emergencyPhone: text(PHONE),
  lastDentalVisit: isoDateOrEmpty,
  clinicId: idOrEmpty,
  // "" queda null y el alta usa USD, como siempre.
  currency: optionalEnum(CURRENCIES),
})

export const transferNotesSchema = nullableText(TEXT_LONG).optional()

// ─── Citas ────────────────────────────────────────────────────────────────────
// La fecha, la hora y la duración las valida validateAppointmentTime; acá solo
// que lleguen con el tipo y el largo esperados.
const appointmentFields = {
  clinicId: id,
  scheduledAt: text(TEXT_TINY),
  durationMinutes: z.number().nullable(),
  gcalSyncEnabled: z.boolean(),
}

export const newAppointmentSchema = z.object({
  ...appointmentFields,
  patientId: id,
  treatmentType: nullableText(TEXT_SHORT),
  notes: nullableText(TEXT_LONG),
})

export const updateAppointmentSchema = newAppointmentSchema.extend({ id })

export const newPatientAppointmentSchema = z.object({
  ...appointmentFields,
  fullName: text(NAME),
  phone: text(PHONE),
  email: nullableText(EMAIL),
  noEmail: z.boolean(),
  referredBy: nullableText(TEXT_SHORT),
  approximateAge: z.number().nullable(),
  reasonForVisit: nullableText(TEXT_SHORT),
})

export const PATIENT_LABELS: Record<string, string> = {
  fullName: "Nombre",
  idNumber: "Cédula",
  dateOfBirth: "Fecha de nacimiento",
  gender: "Género",
  bloodType: "Tipo de sangre",
  occupation: "Ocupación",
  phone: "Teléfono",
  email: "Correo",
  noEmail: "No tiene correo",
  address: "Dirección",
  emergencyContact: "Contacto de emergencia",
  emergencyPhone: "Teléfono de emergencia",
  lastDentalVisit: "Última visita al odontólogo",
  clinicId: "Clínica",
  currency: "Moneda",
  patientId: "Paciente",
  id: "Cita",
  scheduledAt: "Fecha y hora",
  durationMinutes: "Duración",
  treatmentType: "Tratamiento",
  notes: "Notas",
  gcalSyncEnabled: "Sincronizar con Google Calendar",
  referredBy: "Referido por",
  approximateAge: "Edad aproximada",
  reasonForVisit: "Motivo de consulta",
}
