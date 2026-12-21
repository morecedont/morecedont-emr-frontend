"use client"

// Detalle de la cita: lo que se abre al tocar una cita en la agenda o en "Próximas".
// Según el estado y la hora (Venezuela) ofrece cancelar, cambiar la fecha o la hora,
// confirmar, o marcar si el paciente vino. Las acciones las hace AgendaClient.

import Link from "next/link"
import Modal from "@/components/shared/Modal"
import PatientAvatar from "@/components/shared/PatientAvatar"
import { appointmentPhase, type MarkableStatus } from "@/lib/appointment-rules"
import { durationText, endOf, googleLine, rangeTitle, time12, visualStatus } from "@/lib/agenda-rules"
import { venezuelaParts } from "@/lib/venezuela-time"
import type { Appointment } from "@/types/appointments"
import { STATUS_CHIP, STATUS_LABEL } from "./WeekGrid"

const secondaryBtn =
  "flex h-11 flex-1 items-center justify-center gap-2 rounded-lg border border-primary px-4 text-sm font-semibold text-primary transition-colors hover:bg-primary/5 disabled:opacity-50 sm:flex-none"
const primaryBtn =
  "flex h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-gradient-to-br from-primary to-primary-container px-4 text-sm font-semibold text-white shadow-md transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed sm:flex-none"
// "Cancelar cita": en la misma fila que los otros desde 520 px; debajo de eso, en su propia fila. Desde sm queda a la izquierda.
const dangerGhostBtn =
  "order-3 flex h-11 basis-full items-center justify-center gap-2 rounded-lg border border-error/30 px-4 text-sm font-semibold text-error transition-colors hover:bg-error-container/40 disabled:opacity-50 min-[520px]:order-none min-[520px]:basis-auto min-[520px]:flex-1 sm:flex-none sm:mr-auto"
const footerRow = "flex w-full flex-wrap gap-3 sm:justify-end"

interface Props {
  appointment: Appointment
  now: Date
  googleStatus: "on" | "off" | "broken"
  /** Hay una acción en curso: se apagan los botones. */
  busy: boolean
  onClose: () => void
  onMark: (target: MarkableStatus) => void
  onEdit: () => void
  onCancel: () => void
}

const TILE: Record<"ok" | "warn" | "plain", string> = {
  plain: "bg-primary/10 text-primary",
  ok: "bg-success-container text-success",
  warn: "bg-warning-container text-warning",
}

function Row({ icon, label, children, tone = "plain" }: { icon: string; label: string; children: React.ReactNode; tone?: "ok" | "warn" | "plain" }) {
  return (
    <div className="flex items-start gap-3 px-1 py-2">
      <span aria-hidden="true" className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${TILE[tone]}`}>
        <span className="material-symbols-outlined text-xl">{icon}</span>
      </span>
      <span className="flex min-w-0 flex-col pt-px">
        <small className="text-xs text-secondary">{label}</small>
        <b className={`text-sm font-semibold ${tone === "warn" ? "text-warning" : "text-on-surface"}`}>{children}</b>
      </span>
    </div>
  )
}

export default function AppointmentDetail({ appointment, now, googleStatus, busy, onClose, onMark, onEdit, onCancel }: Props) {
  const start = new Date(appointment.scheduled_at)
  const { date, time } = venezuelaParts(start)
  const end = venezuelaParts(endOf(appointment)).time
  const phase = appointmentPhase(appointment.status, start, now)
  const visual = visualStatus(appointment, now) ?? appointment.status
  const firstName = appointment.patient.full_name.split(" ")[0]
  const google = googleLine(appointment, googleStatus)
  const ended = endOf(appointment).getTime() <= now.getTime()
  const reason = appointment.treatment_type?.trim() || "Cita"

  let footer: React.ReactNode
  if (phase === "mark") {
    footer = (
      <div className={footerRow}>
        <button type="button" onClick={() => onMark("no_show")} disabled={busy} className={secondaryBtn}>
          No vino
        </button>
        <button type="button" onClick={() => onMark("completed")} disabled={busy} className={primaryBtn}>
          Asistió
        </button>
      </div>
    )
  } else if (phase === "upcoming") {
    const confirmable = appointment.status === "scheduled"
    footer = (
      <div className={footerRow}>
        <button type="button" onClick={onCancel} disabled={busy} className={dangerGhostBtn}>
          Cancelar cita
        </button>
        <button type="button" onClick={onEdit} disabled={busy} className={confirmable ? secondaryBtn : primaryBtn}>
          Cambiar fecha u hora
        </button>
        {confirmable && (
          <button type="button" onClick={() => onMark("confirmed")} disabled={busy} className={primaryBtn}>
            Marcar confirmada
          </button>
        )}
      </div>
    )
  } else {
    footer = (
      <div className={footerRow}>
        <button type="button" onClick={onClose} className={secondaryBtn}>
          Cerrar
        </button>
      </div>
    )
  }

  return (
    <Modal
      open
      onClose={onClose}
      title={reason}
      size="md"
      dismissible={!busy}
      footer={footer}
      kicker={
        <>
          Cita
          <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_CHIP[visual as keyof typeof STATUS_CHIP]}`}>
            {STATUS_LABEL[visual as keyof typeof STATUS_LABEL]}
          </span>
        </>
      }
    >
      <div className="flex flex-col gap-4">

        <div className="flex items-center gap-3 rounded-2xl bg-surface-container-low py-3 pl-3 pr-2">
          <PatientAvatar fullName={appointment.patient.full_name} size="md" />
          <span className="flex min-w-0 flex-1 flex-col">
            <b className="truncate text-[15px] font-semibold text-on-surface">{appointment.patient.full_name}</b>
            <small className="truncate text-[13px] text-secondary">
              {appointment.patient.id_number || "Sin cédula"} · {appointment.patient.phone || "Sin teléfono"}
            </small>
          </span>
          <Link href={`/patients/${appointment.patient_id}`} className="flex h-11 shrink-0 items-center rounded-lg bg-surface-container-lowest px-3 text-sm font-semibold text-primary transition-colors hover:bg-primary-fixed/40">
            Ver ficha
          </Link>
        </div>

        <div className="flex flex-col">
          <Row icon="calendar_month" label="Fecha">
            {rangeTitle("day", date)}
          </Row>
          <Row icon="schedule" label="Hora">
            {time12(time)} a {time12(end)} <em className="font-normal not-italic text-secondary">· {durationText(appointment.duration_minutes)}</em>
          </Row>
          <Row icon="location_on" label="Clínica">
            {appointment.clinic.name}
          </Row>
          {appointment.notes?.trim() && (
            <Row icon="notes" label="Notas">
              <span className="whitespace-pre-wrap font-normal">{appointment.notes}</span>
            </Row>
          )}
          <Row icon="event_available" label="Google Calendar" tone={google.tone}>
            {google.text}
          </Row>
        </div>

        {phase === "marked" &&
          (appointment.status === "completed" ? (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-success-surface px-4 py-3 text-sm text-success">
              <span aria-hidden="true" className="material-symbols-outlined">
                check_circle
              </span>
              <span className="flex-1 font-semibold">{firstName} vino a la cita.</span>
              <button type="button" onClick={() => onMark("no_show")} disabled={busy} className="flex h-11 items-center font-semibold underline disabled:opacity-50">
                Cambiar a No vino
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl bg-error-surface px-4 py-3 text-sm text-error">
              <span aria-hidden="true" className="material-symbols-outlined">
                warning
              </span>
              <span className="flex-1 font-semibold">{firstName} no vino a la cita.</span>
              <button type="button" onClick={() => onMark("completed")} disabled={busy} className="flex h-11 items-center font-semibold underline disabled:opacity-50">
                Cambiar a Asistió
              </button>
            </div>
          ))}

        {phase === "mark" && (
          <div className="rounded-2xl bg-warning-surface px-4 py-3 text-on-warning-surface">
            <b className="block text-[15px]">¿{firstName} vino a la cita?</b>
            <small className="mt-0.5 block text-[13px]">
              {ended ? "Ya pasó y nadie la marcó." : "La cita ya empezó."} Márcalo para llevar la cuenta de quién falta.
            </small>
          </div>
        )}
      </div>
    </Modal>
  )
}

const dangerBtn =
  "flex h-11 items-center justify-center gap-2 rounded-lg bg-error px-6 text-sm font-semibold text-white transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
const backBtn =
  "flex h-11 items-center justify-center gap-2 rounded-lg border border-primary px-6 text-sm font-semibold text-primary transition-colors hover:bg-primary/5 disabled:opacity-50"

/** Pregunta antes de cancelar. Cancelar no borra la cita: queda `cancelled` y desaparece de la agenda. */
export function CancelAppointmentModal({
  appointment,
  googleStatus,
  busy,
  onClose,
  onConfirm,
}: {
  appointment: Appointment
  googleStatus: "on" | "off" | "broken"
  busy: boolean
  onClose: () => void
  onConfirm: () => void
}) {
  const inGoogle = googleStatus === "on" && appointment.gcal_sync_enabled
  const name = appointment.patient.full_name
  return (
    <Modal
      open
      onClose={onClose}
      kicker="Cita"
      title="¿Cancelar esta cita?"
      size="sm"
      dismissible={!busy}
      footer={
        <>
          <button type="button" onClick={onClose} disabled={busy} className={backBtn}>
            Volver
          </button>
          <button type="button" onClick={onConfirm} disabled={busy} className={dangerBtn}>
            {busy ? "Cancelando…" : "Cancelar cita"}
          </button>
        </>
      }
    >
      <p className="text-sm text-on-surface-variant">
        Se quita de tu agenda{inGoogle ? " y de tu Google Calendar" : ""}.{" "}
        {appointment.patient.email ? `Le avisamos a ${name} por correo.` : `${name} no tiene correo: avísale tú.`}
      </p>
    </Modal>
  )
}
