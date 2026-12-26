"use server"

import { revalidatePath, revalidateTag } from "next/cache"
import { after } from "next/server"
import { requireActiveProfile } from "@/lib/session"
import { prisma } from "@/lib/prisma"
import { Prisma } from "@prisma/client"
import type {
  NewAppointmentInput,
  UpdateAppointmentInput,
  NewPatientAppointmentInput,
} from "@/types/appointments"
import {
  createCalendarEvent,
  updateCalendarEvent,
  deleteCalendarEvent,
  isGoogleConnected,
  type CalendarEventInput,
} from "@/lib/google/calendar"
import { resolvePatientEmail } from "@/lib/patient-email"
import { appointmentEventText } from "@/lib/google/event-text"
import { parseInput } from "@/lib/schemas/common"
import {
  PATIENT_LABELS,
  newAppointmentSchema,
  newPatientAppointmentSchema,
  updateAppointmentSchema,
} from "@/lib/schemas/patients"
import { isOwnClinic } from "@/lib/clinic-access"
import {
  findOverlaps,
  hasStarted,
  overlapWarning,
  statusAfterEdit,
  validateAppointmentTime,
  validateStatusChange,
  type MarkableStatus,
} from "@/lib/appointment-rules"
import {
  notifyAppointment,
  loadAppointmentForNotice,
  shouldNotifyAppointment,
} from "@/lib/appointment-notify"

// ─── Reglas compartidas por crear, agendar paciente nuevo y editar ────────────

/** La clínica tiene que ser una de las que registró el doctor (clinics.created_by). */
const isDoctorClinic = (doctorId: string, clinicId: string) => isOwnClinic(doctorId, clinicId)

/**
 * Después de crear, cambiar, cancelar, borrar o marcar una cita se refresca todo lo que la
 * muestra: la agenda, la lista de pacientes, la ficha del paciente e Inicio.
 */
function refreshAppointmentViews(doctorId: string, ...patientIds: string[]) {
  revalidatePath("/agenda")
  revalidatePath("/patients")
  for (const id of new Set(patientIds)) revalidatePath(`/patients/${id}`)
  revalidateTag(`dashboard-metrics-${doctorId}`, "max")
}

/** Aviso (no bloquea) si la cita se cruza con otra activa del mismo doctor. */
async function overlapWarningFor(
  doctorId: string,
  when: Date,
  durationMinutes: number,
  ignoreId?: string
): Promise<string | undefined> {
  try {
    // Ninguna cita dura más de 4 h: alcanza con mirar 4 h antes.
    const from = new Date(when.getTime() - 4 * 60 * 60_000)
    const to = new Date(when.getTime() + durationMinutes * 60_000)
    const nearby = await prisma.appointments.findMany({
      where: {
        doctor_id: doctorId,
        status: { in: ["scheduled", "confirmed"] },
        scheduled_at: { gte: from, lt: to },
      },
      select: { id: true, scheduled_at: true, duration_minutes: true },
    })
    return overlapWarning(findOverlaps(when, durationMinutes, nearby, ignoreId).length)
  } catch (err) {
    console.error("overlapWarningFor:", err)
    return undefined
  }
}

// ─── Sync best-effort a Google Calendar ───────────────────────────────────────
// Nada de lo de acá lanza: la mutación de la cita nunca depende del sync.

/** Log de auditoría de un intento de sync. Accesorio: si falla, no propaga. */
async function logSync(
  appointmentId: string,
  operation: "create" | "update" | "delete",
  status: "ok" | "error",
  errorMessage?: string
): Promise<void> {
  try {
    await prisma.appointment_sync_log.create({
      data: {
        appointment_id: appointmentId,
        operation,
        direction: "push",
        status,
        error_message: errorMessage ?? null,
      },
    })
  } catch {
    /* el log es accesorio; no propagar */
  }
}

/**
 * Arma el cuerpo del evento de calendario desde los datos de la cita. Sin el
 * nombre completo ni el tratamiento: el calendario de Google es de un tercero y se
 * comparte (ver lib/calendar-event-text.ts).
 */
function buildEventInput(a: {
  scheduled_at: Date
  duration_minutes: number
  treatment_type: string | null
  patient: { full_name: string; email: string | null }
}): CalendarEventInput {
  return {
    ...appointmentEventText(a.patient.full_name),
    startISO: a.scheduled_at.toISOString(),
    durationMinutes: a.duration_minutes,
  }
}

/**
 * Crea el evento en Google para una cita recién dada de alta (o pendiente).
 * Marca la cita synced/error. No lanza.
 */
async function pushCreate(
  doctorId: string,
  appointmentId: string,
  event: CalendarEventInput
): Promise<void> {
  try {
    if (!(await isGoogleConnected(doctorId))) return // queda pending → backfill al conectar

    const result = await createCalendarEvent(doctorId, event)
    if ("eventId" in result) {
      await prisma.appointments.update({
        where: { id: appointmentId },
        data: { gcal_event_id: result.eventId, gcal_sync_status: "synced" },
      })
      await logSync(appointmentId, "create", "ok")
    } else {
      await prisma.appointments.update({
        where: { id: appointmentId },
        data: { gcal_sync_status: "error" },
      })
      await logSync(appointmentId, "create", "error", result.error)
    }
  } catch (err) {
    console.error("pushCreate:", err)
    await logSync(
      appointmentId,
      "create",
      "error",
      err instanceof Error ? err.message : "unknown"
    )
  }
}

/**
 * Reconcilia el estado en Google tras editar una cita. Devuelve el parche de
 * campos gcal_* a persistir. No lanza.
 */
async function reconcileGoogleForUpdate(
  doctorId: string,
  appointment: {
    id: string
    gcal_event_id: string | null
  },
  event: CalendarEventInput,
  gcalSyncEnabled: boolean
): Promise<{ gcal_event_id?: string | null; gcal_sync_status?: string }> {
  try {
    // Sync desactivado para esta cita: si había evento, lo quitamos del calendario.
    if (!gcalSyncEnabled) {
      if (appointment.gcal_event_id) {
        const r = await deleteCalendarEvent(doctorId, appointment.gcal_event_id)
        await logSync(
          appointment.id,
          "delete",
          "ok" in r ? "ok" : "error",
          "ok" in r ? undefined : r.error
        )
        // No se pudo borrar (por ejemplo, conexión rota): se guarda el id para borrarlo al reconectar.
        if (!("ok" in r)) return { gcal_sync_status: "pending" }
      }
      return { gcal_event_id: null, gcal_sync_status: "pending" }
    }

    // Activado pero sin conexión: queda pending para el backfill.
    if (!(await isGoogleConnected(doctorId))) {
      return { gcal_sync_status: "pending" }
    }

    // Ya tenía evento → patch (y si Google lo perdió, recrear).
    if (appointment.gcal_event_id) {
      const r = await updateCalendarEvent(
        doctorId,
        appointment.gcal_event_id,
        event
      )
      if ("eventId" in r) {
        await logSync(appointment.id, "update", "ok")
        return { gcal_sync_status: "synced" }
      }
      if (r.error === "not_found") {
        const c = await createCalendarEvent(doctorId, event)
        if ("eventId" in c) {
          await logSync(appointment.id, "create", "ok")
          return { gcal_event_id: c.eventId, gcal_sync_status: "synced" }
        }
        await logSync(appointment.id, "create", "error", c.error)
        return { gcal_sync_status: "error" }
      }
      await logSync(appointment.id, "update", "error", r.error)
      return { gcal_sync_status: "error" }
    }

    // No tenía evento (recién activado el sync) → crear.
    const c = await createCalendarEvent(doctorId, event)
    if ("eventId" in c) {
      await logSync(appointment.id, "create", "ok")
      return { gcal_event_id: c.eventId, gcal_sync_status: "synced" }
    }
    await logSync(appointment.id, "create", "error", c.error)
    return { gcal_sync_status: "error" }
  } catch (err) {
    console.error("reconcileGoogleForUpdate:", err)
    return { gcal_sync_status: "error" }
  }
}

// ─── Búsqueda de pacientes (autocomplete del slide-over) ──────────────────────

export async function searchPatientsForAppointment(query: string) {
  const profile = await requireActiveProfile()
  if (!profile) return []

  const q = query.trim()
  if (q.length < 2) return []

  const patients = await prisma.patients.findMany({
    where: {
      current_doctor_id: profile.id,
      OR: [
        { full_name: { contains: q, mode: Prisma.QueryMode.insensitive } },
        { id_number: { contains: q, mode: Prisma.QueryMode.insensitive } },
      ],
    },
    select: { id: true, full_name: true, id_number: true, email: true },
    orderBy: { full_name: "asc" },
    take: 10,
  })

  return patients
}

// ─── Crear cita ───────────────────────────────────────────────────────────────

export async function createAppointment(
  rawInput: NewAppointmentInput
): Promise<{ error?: string; appointmentId?: string; warning?: string }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }

  // Una action se puede llamar con un POST armado a mano: se valida la forma y el
  // largo antes de todo (las reglas de hora, correo y clínica vienen después).
  const parsed = parseInput(newAppointmentSchema, rawInput, PATIENT_LABELS)
  if ("error" in parsed) return { error: parsed.error }
  const input = parsed.data

  const {
    patientId,
    clinicId,
    scheduledAt,
    durationMinutes,
    treatmentType,
    notes,
    gcalSyncEnabled,
  } = input

  if (!patientId || !clinicId || !scheduledAt) {
    return { error: "Paciente, clínica y fecha/hora son requeridos" }
  }

  // Control de acceso: el paciente debe pertenecer al doctor.
  const patientAccess = await prisma.patients.findUnique({
    where: { id: patientId },
    select: { current_doctor_id: true },
  })
  if (!patientAccess || patientAccess.current_doctor_id !== profile.id) {
    return { error: "No tienes acceso a este paciente" }
  }

  const time = validateAppointmentTime({ scheduledAt, durationMinutes })
  if ("error" in time) return { error: time.error }
  const { when } = time
  if (!(await isDoctorClinic(profile.id, clinicId))) {
    return { error: "Elige una de tus clínicas" }
  }

  try {
    const appointment = await prisma.appointments.create({
      data: {
        doctor_id: profile.id,
        patient_id: patientId,
        clinic_id: clinicId,
        scheduled_at: when,
        duration_minutes: time.durationMinutes,
        treatment_type: treatmentType?.trim() || null,
        notes: notes?.trim() || null,
        status: "scheduled",
        // Queda "pending" hasta que el sync best-effort la marque.
        gcal_sync_status: "pending",
        // Opt-out por cita: el doctor puede excluir esta cita del sync.
        gcal_sync_enabled: gcalSyncEnabled,
      },
      include: { patient: { select: { full_name: true, email: true } } },
    })

    // Sync best-effort a Google Calendar: nunca rompe el alta de la cita.
    if (gcalSyncEnabled) {
      await pushCreate(
        profile.id,
        appointment.id,
        buildEventInput(appointment)
      )
    }

    // Aviso por correo al paciente y al doctor, después de responder.
    const doctorId = profile.id
    after(() =>
      notifyAppointment({ kind: "scheduled", appointmentId: appointment.id, doctorId })
    )

    const warning = await overlapWarningFor(
      profile.id,
      when,
      time.durationMinutes,
      appointment.id
    )
    refreshAppointmentViews(profile.id, patientId)
    return { appointmentId: appointment.id, warning }
  } catch (err) {
    console.error("createAppointment:", err)
    return { error: "No se pudo crear la cita" }
  }
}

// ─── Agendar paciente nuevo (registro mínimo + primera cita) ──────────────────
// Crea el paciente en estado pending_first_visit + su primera cita en una sola
// transacción, SIN historia clínica (se completa en la consulta). El sync a
// Google Calendar es best-effort y nunca revierte lo ya creado.

export async function scheduleNewPatient(
  rawInput: NewPatientAppointmentInput
): Promise<{
  error?: string
  patientId?: string
  appointmentId?: string
  warning?: string
}> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }

  // Una action se puede llamar con un POST armado a mano: se valida la forma y el
  // largo antes de todo (las reglas de hora, correo y clínica vienen después).
  const parsed = parseInput(newPatientAppointmentSchema, rawInput, PATIENT_LABELS)
  if ("error" in parsed) return { error: parsed.error }
  const input = parsed.data

  const {
    fullName,
    phone,
    email,
    noEmail,
    referredBy,
    approximateAge,
    clinicId,
    scheduledAt,
    durationMinutes,
    reasonForVisit,
    gcalSyncEnabled,
  } = input

  // Datos administrativos mínimos.
  if (!fullName?.trim()) return { error: "El nombre es requerido" }
  if (!phone?.trim()) return { error: "El teléfono es requerido" }
  const mail = resolvePatientEmail(email, noEmail)
  if ("error" in mail) return { error: mail.error }
  if (!clinicId) return { error: "La clínica es requerida" }
  if (!scheduledAt) return { error: "La fecha y hora son requeridas" }

  const time = validateAppointmentTime({ scheduledAt, durationMinutes })
  if ("error" in time) return { error: time.error }
  const { when } = time

  if (
    approximateAge != null &&
    (!Number.isInteger(approximateAge) || approximateAge < 0 || approximateAge > 130)
  ) {
    return { error: "Edad aproximada inválida" }
  }

  if (!(await isDoctorClinic(profile.id, clinicId))) {
    return { error: "Elige una de tus clínicas" }
  }

  try {
    // Paciente + cita atómicos: o quedan ambos, o ninguno.
    const { patientId, appointment } = await prisma.$transaction(async (tx) => {
      const patient = await tx.patients.create({
        data: {
          full_name: fullName.trim(),
          phone: phone.trim(),
          email: mail.email,
          referred_by: referredBy?.trim() || null,
          approximate_age: approximateAge ?? null,
          status: "pending_first_visit",
          // Ownership: el doctor que agenda es creador y propietario actual
          // (satisface la RLS INSERT: created_by = current_doctor_id = auth.uid()).
          created_by: profile.id,
          current_doctor_id: profile.id,
        },
      })

      const appointment = await tx.appointments.create({
        data: {
          doctor_id: profile.id,
          patient_id: patient.id,
          clinic_id: clinicId,
          scheduled_at: when,
          duration_minutes: time.durationMinutes,
          // "Motivo de consulta" es texto libre → treatment_type.
          treatment_type: reasonForVisit?.trim() || null,
          status: "scheduled",
          gcal_sync_status: "pending",
          gcal_sync_enabled: gcalSyncEnabled,
        },
        include: { patient: { select: { full_name: true, email: true } } },
      })

      return { patientId: patient.id, appointment }
    })

    // Sync best-effort a Google Calendar: fuera de la transacción, nunca revierte.
    // Si falla, la cita queda gcal_sync_status="pending" y la levanta el backfill.
    if (gcalSyncEnabled) {
      await pushCreate(profile.id, appointment.id, buildEventInput(appointment))
    }

    const doctorId = profile.id
    after(() =>
      notifyAppointment({ kind: "scheduled", appointmentId: appointment.id, doctorId })
    )

    revalidatePath("/agenda")
    revalidatePath("/patients")
    revalidateTag(`dashboard-metrics-${profile.id}`, "max")
    const warning = await overlapWarningFor(
      profile.id,
      when,
      time.durationMinutes,
      appointment.id
    )
    return { patientId, appointmentId: appointment.id, warning }
  } catch (err) {
    console.error("scheduleNewPatient:", err)
    return { error: "No se pudo agendar el paciente" }
  }
}

// ─── Avisos al editar ─────────────────────────────────────────────────────────

/**
 * Avisa por correo lo que cambió al editar una cita. Si cambió el paciente, al
 * de antes le llega la cancelación y al nuevo la cita. Si solo cambiaron las
 * notas o el motivo, no sale ningún correo. No lanza.
 */
async function notifyUpdate(
  doctorId: string,
  before: {
    id: string
    status: string
    scheduled_at: Date
    duration_minutes: number
    clinic_id: string
    patient_id: string
    patient: { full_name: string; email: string | null }
  },
  after: {
    status: string
    scheduled_at: Date
    duration_minutes: number
    clinic_id: string
    patient_id: string
  }
): Promise<void> {
  const wasActive = shouldNotifyAppointment(before)
  const isActive = shouldNotifyAppointment(after)
  const appointmentId = before.id
  const moved =
    before.scheduled_at.getTime() !== after.scheduled_at.getTime() ||
    before.duration_minutes !== after.duration_minutes ||
    before.clinic_id !== after.clinic_id

  if (before.patient_id !== after.patient_id) {
    if (wasActive) {
      await notifyAppointment({
        kind: "cancelled",
        appointmentId,
        doctorId,
        audiences: ["patient"],
        patient: before.patient,
      })
    }
    if (isActive) {
      await notifyAppointment({ kind: "scheduled", appointmentId, doctorId, audiences: ["patient"] })
      await notifyAppointment({
        kind: moved ? "rescheduled" : "scheduled",
        appointmentId,
        doctorId,
        audiences: ["doctor"],
        previous: moved ? before : null,
      })
    }
    return
  }

  if (moved && isActive) {
    await notifyAppointment({ kind: "rescheduled", appointmentId, doctorId, previous: before })
  }
}

// ─── Editar cita ──────────────────────────────────────────────────────────────

export async function updateAppointment(
  rawInput: UpdateAppointmentInput
): Promise<{ error?: string; appointmentId?: string; warning?: string }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }

  // Una action se puede llamar con un POST armado a mano: se valida la forma y el
  // largo antes de todo (las reglas de hora, correo y clínica vienen después).
  const parsed = parseInput(updateAppointmentSchema, rawInput, PATIENT_LABELS)
  if ("error" in parsed) return { error: parsed.error }
  const input = parsed.data

  const {
    id,
    patientId,
    clinicId,
    scheduledAt,
    durationMinutes,
    treatmentType,
    notes,
    gcalSyncEnabled,
  } = input

  if (!id || !patientId || !clinicId || !scheduledAt) {
    return { error: "Paciente, clínica y fecha/hora son requeridos" }
  }

  // La cita debe ser del doctor.
  const existing = await prisma.appointments.findUnique({
    where: { id },
    select: {
      id: true,
      doctor_id: true,
      gcal_event_id: true,
      scheduled_at: true,
      duration_minutes: true,
      clinic_id: true,
      patient_id: true,
      status: true,
      patient: { select: { full_name: true, email: true } },
    },
  })
  if (!existing || existing.doctor_id !== profile.id) {
    return { error: "No tienes acceso a esta cita" }
  }
  if (existing.status === "cancelled") return { error: "Esa cita está cancelada." }

  // Acceso al paciente destino.
  const patientAccess = await prisma.patients.findUnique({
    where: { id: patientId },
    select: { current_doctor_id: true },
  })
  if (!patientAccess || patientAccess.current_doctor_id !== profile.id) {
    return { error: "No tienes acceso a este paciente" }
  }

  const time = validateAppointmentTime(
    { scheduledAt, durationMinutes },
    new Date(),
    existing.scheduled_at
  )
  if ("error" in time) return { error: time.error }
  const { when } = time
  if (!(await isDoctorClinic(profile.id, clinicId))) {
    return { error: "Elige una de tus clínicas" }
  }

  // Fecha, hora o duración: lo que obliga a confirmar otra vez y no se puede hacer con una cita que ya pasó.
  const moved =
    existing.scheduled_at.getTime() !== when.getTime() || existing.duration_minutes !== time.durationMinutes
  if (moved && hasStarted(existing.scheduled_at)) {
    return { error: "Esa cita ya empezó: no se puede mover. Márcala como completada o como que no vino." }
  }

  try {
    const appointment = await prisma.appointments.update({
      where: { id },
      data: {
        // Si estaba Confirmada y cambió la fecha o la hora, vuelve a Agendada.
        status: statusAfterEdit(existing.status, moved),
        patient_id: patientId,
        clinic_id: clinicId,
        scheduled_at: when,
        duration_minutes: time.durationMinutes,
        treatment_type: treatmentType?.trim() || null,
        notes: notes?.trim() || null,
        gcal_sync_enabled: gcalSyncEnabled,
        updated_at: new Date(),
      },
      include: { patient: { select: { full_name: true, email: true } } },
    })

    const patch = await reconcileGoogleForUpdate(
      profile.id,
      existing,
      buildEventInput(appointment),
      gcalSyncEnabled
    )
    if (Object.keys(patch).length > 0) {
      await prisma.appointments.update({
        where: { id },
        // gcal_sync_status es un enum; el string literal calza con sus valores.
        data: patch as Prisma.appointmentsUpdateInput,
      })
    }

    after(() => notifyUpdate(profile.id, existing, appointment))

    const warning = await overlapWarningFor(profile.id, when, time.durationMinutes, id)
    refreshAppointmentViews(profile.id, patientId, existing.patient_id)
    return { appointmentId: id, warning }
  } catch (err) {
    console.error("updateAppointment:", err)
    return { error: "No se pudo actualizar la cita" }
  }
}

// ─── Cancelar cita (soft: queda en el historial, se quita del calendario) ─────

export async function cancelAppointment(
  appointmentId: string
): Promise<{ error?: string; success?: boolean }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }

  const existing = await prisma.appointments.findUnique({
    where: { id: appointmentId },
    select: {
      id: true,
      doctor_id: true,
      gcal_event_id: true,
      status: true,
      scheduled_at: true,
      patient_id: true,
    },
  })
  if (!existing || existing.doctor_id !== profile.id) {
    return { error: "No tienes acceso a esta cita" }
  }
  if (existing.status === "cancelled") return { error: "Esa cita ya está cancelada." }
  if (hasStarted(existing.scheduled_at)) {
    return { error: "Esa cita ya empezó: no se puede cancelar. Márcala como completada o como que no vino." }
  }

  try {
    // Si el evento no se pudo borrar (por ejemplo, conexión rota), la cita conserva su id y
    // syncPendingAppointments lo borra al reconectar.
    let eventGone = true
    if (existing.gcal_event_id) {
      const r = await deleteCalendarEvent(profile.id, existing.gcal_event_id)
      eventGone = "ok" in r
      await logSync(
        appointmentId,
        "delete",
        "ok" in r ? "ok" : "error",
        "ok" in r ? undefined : r.error
      )
    }

    await prisma.appointments.update({
      where: { id: appointmentId },
      data: {
        status: "cancelled",
        gcal_event_id: eventGone ? null : existing.gcal_event_id,
        gcal_sync_status: "pending",
        updated_at: new Date(),
      },
    })

    if (shouldNotifyAppointment(existing)) {
      const doctorId = profile.id
      after(() => notifyAppointment({ kind: "cancelled", appointmentId, doctorId }))
    }

    refreshAppointmentViews(profile.id, existing.patient_id)
    return { success: true }
  } catch (err) {
    console.error("cancelAppointment:", err)
    return { error: "No se pudo cancelar la cita" }
  }
}

// ─── Marcar la cita: confirmada, completada o no vino ─────────────────────────

/**
 * Cambia el estado de una cita del doctor (no manda correo ni toca Google Calendar):
 * - `confirmed`: el paciente confirmó por teléfono; solo si la cita está Agendada y no empezó.
 * - `completed` / `no_show`: solo si la cita ya empezó; se puede corregir de una a otra.
 */
export async function setAppointmentStatus(
  appointmentId: string,
  status: MarkableStatus
): Promise<{ error?: string; success?: boolean }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }

  const existing = await prisma.appointments.findUnique({
    where: { id: appointmentId },
    select: { id: true, doctor_id: true, patient_id: true, status: true, scheduled_at: true },
  })
  if (!existing || existing.doctor_id !== profile.id) {
    return { error: "No tienes acceso a esta cita" }
  }

  const check = validateStatusChange({
    current: existing.status,
    target: status,
    scheduledAt: existing.scheduled_at,
  })
  if ("error" in check) return { error: check.error }

  try {
    await prisma.appointments.update({
      where: { id: appointmentId },
      data: { status, updated_at: new Date() },
    })
    refreshAppointmentViews(profile.id, existing.patient_id)
    return { success: true }
  } catch (err) {
    console.error("setAppointmentStatus:", err)
    return { error: "No se pudo cambiar el estado de la cita" }
  }
}

// ─── Borrar cita (hard: elimina el registro y el evento de Google) ────────────

export async function deleteAppointment(
  appointmentId: string
): Promise<{ error?: string; success?: boolean }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }

  const existing = await prisma.appointments.findUnique({
    where: { id: appointmentId },
    select: { id: true, doctor_id: true, gcal_event_id: true, patient_id: true },
  })
  if (!existing || existing.doctor_id !== profile.id) {
    return { error: "No tienes acceso a esta cita" }
  }

  try {
    // Borramos el evento de Google primero (best-effort). Si la cita ya no
    // existe, el log cae por cascade igual, así que logueamos sólo en éxito.
    if (existing.gcal_event_id) {
      await deleteCalendarEvent(profile.id, existing.gcal_event_id)
    }

    // Si la cita seguía en pie, avisamos que se canceló. Se lee antes de
    // borrarla porque después ya no está.
    const snapshot = await prisma.appointments.findUnique({
      where: { id: appointmentId },
      select: { status: true, scheduled_at: true },
    })
    const notice =
      snapshot && shouldNotifyAppointment(snapshot)
        ? await loadAppointmentForNotice(appointmentId)
        : null

    // El sync_log se borra por cascade (onDelete: Cascade).
    await prisma.appointments.delete({ where: { id: appointmentId } })

    if (notice) {
      const doctorId = profile.id
      after(() =>
        notifyAppointment({ kind: "cancelled", appointmentId, doctorId, snapshot: notice })
      )
    }

    refreshAppointmentViews(profile.id, existing.patient_id)
    return { success: true }
  } catch (err) {
    console.error("deleteAppointment:", err)
    return { error: "No se pudo eliminar la cita" }
  }
}

// ─── Backfill: sincroniza las citas pendientes al conectar/reconectar Google ──

export async function syncPendingAppointments(): Promise<{
  synced: number
  failed: number
}> {
  const profile = await requireActiveProfile()
  if (!profile) return { synced: 0, failed: 0 }
  const doctorId = profile.id

  // Sólo citas futuras, con sync activado, aún sin evento en Google.
  const pending = await prisma.appointments.findMany({
    where: {
      doctor_id: doctorId,
      gcal_sync_enabled: true,
      gcal_event_id: null,
      status: { not: "cancelled" },
      scheduled_at: { gte: new Date() },
      gcal_sync_status: { in: ["pending", "error", "offline_queued"] },
    },
    include: { patient: { select: { full_name: true, email: true } } },
    orderBy: { scheduled_at: "asc" },
  })

  let synced = 0
  let failed = 0
  for (const a of pending) {
    const before = a.gcal_event_id
    await pushCreate(doctorId, a.id, buildEventInput(a))
    // pushCreate persiste el resultado; releemos sólo el flag mínimo.
    const after = await prisma.appointments.findUnique({
      where: { id: a.id },
      select: { gcal_event_id: true },
    })
    if (after?.gcal_event_id && after.gcal_event_id !== before) synced++
    else failed++
  }

  // Citas que ya tenían evento y cambiaron, se cancelaron o dejaron de copiarse mientras
  // Google no respondía (conexión rota): se ponen al día en Google. No suman a `synced`, que
  // cuenta las citas copiadas (el aviso de la agenda dice "Copiamos tus N citas próximas").
  let updated = 0
  const stale = (await isGoogleConnected(doctorId))
    ? await prisma.appointments.findMany({
        where: {
          doctor_id: doctorId,
          gcal_event_id: { not: null },
          gcal_sync_status: { in: ["pending", "error", "offline_queued"] },
        },
        include: { patient: { select: { full_name: true, email: true } } },
        orderBy: { scheduled_at: "asc" },
      })
    : []

  for (const a of stale) {
    const eventId = a.gcal_event_id as string
    if (a.status === "cancelled") {
      const r = await deleteCalendarEvent(doctorId, eventId)
      await logSync(a.id, "delete", "ok" in r ? "ok" : "error", "ok" in r ? undefined : r.error)
      if ("ok" in r) {
        await prisma.appointments.update({ where: { id: a.id }, data: { gcal_event_id: null } })
        updated++
      } else failed++
      continue
    }
    const patch = await reconcileGoogleForUpdate(
      doctorId,
      { id: a.id, gcal_event_id: eventId },
      buildEventInput(a),
      a.gcal_sync_enabled
    )
    await prisma.appointments.update({
      where: { id: a.id },
      // gcal_sync_status es un enum; el string literal calza con sus valores.
      data: patch as Prisma.appointmentsUpdateInput,
    })
    if (patch.gcal_sync_status === "synced" || patch.gcal_event_id === null) updated++
    else failed++
  }

  if (synced > 0 || updated > 0) revalidatePath("/agenda")
  return { synced, failed }
}
