"use client"

import Link from "next/link"
import type { TodayAppointment } from "@/lib/data/today"
import { time12 } from "@/lib/inicio-rules"
import { venezuelaTime } from "@/lib/venezuela-time"
import { useMinute } from "../../components/use-minute"

const STATUS: Record<TodayAppointment["status"], { label: string; dot: string; chip: string; card: string }> = {
  confirmed: { label: "Confirmada", dot: "border-dot-confirmed", chip: "bg-ok-bg text-ok", card: "bg-brand-wash hover:bg-brand-tint" },
  scheduled: { label: "Agendada", dot: "border-dot-scheduled", chip: "bg-wa-bg text-wa", card: "bg-brand-wash hover:bg-brand-tint" },
  completed: { label: "Completada", dot: "border-dot-done", chip: "bg-neutral-chip text-neutral-chip-text", card: "bg-surface-container-low hover:bg-surface-container" },
  no_show: { label: "No vino", dot: "border-dot-missed", chip: "bg-danger-chip text-danger-chip-text", card: "bg-surface-container-low hover:bg-surface-container" },
}

const clock = (iso: string) => time12(venezuelaTime(new Date(iso)))

interface TodayAgendaProps {
  /** Citas de hoy sin canceladas, por hora. */
  appointments: TodayAppointment[]
  /** Instante en que el servidor armó la página (ms). */
  serverNow: number
}

type Slot = { kind: "now" } | { kind: "appointment"; appointment: TodayAppointment }

// "Agenda de hoy": las citas con una línea de tiempo y la marca "Ahora" antes de la
// primera que todavía no empieza (o al final si ya empezaron todas).
export default function TodayAgenda({ appointments, serverNow }: TodayAgendaProps) {
  const nowMs = useMinute(serverNow)

  const slots: Slot[] = appointments.map((appointment) => ({ kind: "appointment", appointment }))
  if (appointments.length > 0) {
    const firstUpcoming = appointments.findIndex((a) => new Date(a.start).getTime() > nowMs)
    slots.splice(firstUpcoming === -1 ? slots.length : firstUpcoming, 0, { kind: "now" })
  }

  return (
    <section aria-labelledby="agenda-hoy" className="flex min-w-0 flex-[1_1_340px] flex-col gap-3.5 rounded-[20px] bg-surface-container-lowest p-5.5">
      <div className="flex items-center justify-between gap-2">
        <h2 id="agenda-hoy" className="font-display text-lg font-bold tracking-tight text-navy">Agenda de hoy</h2>
        <Link href="/agenda" className="inline-flex h-11 items-center text-sm font-semibold text-brand transition-colors hover:text-brand-deep">
          Ver agenda
        </Link>
      </div>

      {appointments.length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-2.5 py-7 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-wash text-brand" aria-hidden="true">
            <span className="material-symbols-outlined text-[28px]">event_available</span>
          </span>
          <p className="font-bold text-navy">No tienes citas hoy</p>
          <p className="text-sm text-muted">Las citas de hoy aparecerán aquí.</p>
        </div>
      ) : (
        <ol className="flex flex-col gap-3">
          {slots.map((slot, i) => {
            const first = i === 0
            const last = i === slots.length - 1
            // Línea de la izquierda: sigue entre un punto y el siguiente.
            const isNow = slot.kind === "now"
            const line = slots.length === 1 ? "hidden" : first ? (isNow ? "top-1.5 -bottom-3" : "top-5 -bottom-3") : last ? (isNow ? "top-0 h-1.5" : "top-0 h-5") : "top-0 -bottom-3"

            return (
              <li
                key={slot.kind === "now" ? "now" : slot.appointment.id}
                className="relative grid grid-cols-[4rem_0.875rem_minmax(0,1fr)] items-start gap-x-3"
              >
                <span className={`absolute left-20.5 w-0.5 bg-track ${line}`} aria-hidden="true" />

                {slot.kind === "now" ? (
                  <>
                    <p className="flex h-3.5 items-center justify-end text-[11px] font-bold uppercase leading-none tracking-wider text-brand">Ahora</p>
                    <i className="relative z-10 h-3.5 w-3.5 justify-self-center rounded-full bg-brand ring-4 ring-surface-container-lowest" aria-hidden="true" />
                    <span />
                  </>
                ) : (
                  <>
                    <p className="flex flex-col items-end whitespace-nowrap pt-3">
                      <b className="text-[13px] font-semibold text-navy">{clock(slot.appointment.start)}</b>
                      <small className="text-[11px] text-muted">{clock(slot.appointment.end)}</small>
                    </p>
                    <i
                      className={`relative z-10 mt-4 h-3.5 w-3.5 justify-self-center rounded-full border-[3px] bg-surface-container-lowest ring-4 ring-surface-container-lowest ${STATUS[slot.appointment.status].dot}`}
                      aria-hidden="true"
                    />
                    <Link
                      href={`/patients/${slot.appointment.patientId}`}
                      className={`flex min-w-0 flex-col gap-0.5 rounded-2xl px-4 py-3.5 text-navy transition-colors ${STATUS[slot.appointment.status].card}`}
                    >
                      <span className="flex items-start justify-between gap-2">
                        <b className="text-sm font-semibold">{slot.appointment.patientName}</b>
                        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${STATUS[slot.appointment.status].chip}`}>
                          {STATUS[slot.appointment.status].label}
                        </span>
                      </span>
                      {slot.appointment.treatment && <span className="text-[13px] text-muted">{slot.appointment.treatment}</span>}
                      <small className="text-xs text-muted">{slot.appointment.clinicName}</small>
                    </Link>
                  </>
                )}
              </li>
            )
          })}
        </ol>
      )}

      <Link
        href="/agenda"
        className="mt-auto flex h-11.5 items-center justify-center gap-2 rounded-[14px] bg-brand-wash text-sm font-semibold text-brand transition-all hover:-translate-y-px hover:bg-brand-tint hover:text-brand-deep motion-reduce:transform-none"
      >
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">add</span>
        {appointments.length === 0 ? "Agendar cita" : "Agendar otra cita"}
      </Link>
    </section>
  )
}
