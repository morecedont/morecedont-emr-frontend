"use client"

// Resumen de un paciente: la columna de la derecha (desde 1200 px) y el panel que se abre
// al tocar una fila en pantallas más chicas. Mismo contenido, mismas reglas de permiso:
// el dueño puede agendar y traspasar; el compartido solo abre la ficha.

import Link from "next/link"
import PatientAvatar from "@/components/shared/PatientAvatar"
import { relativeDay, time12 } from "@/lib/agenda-rules"
import { visitDateFull } from "@/lib/patient-list-rules"
import StatusChip from "./StatusChip"
import type { PatientListRow } from "./PatientsList"

type Props = {
  patient: PatientListRow
  todayIso: string
  /** Solo en el panel: botón para cerrarlo. */
  onClose?: () => void
  onSchedule: () => void
  onTransfer: () => void
}

function Fact({ icon, label, value, empty }: { icon: string; label: string; value: string | null; empty: string }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-surface-container text-secondary">
        <span className="material-symbols-outlined text-lg">{icon}</span>
      </span>
      <div className="flex min-w-0 flex-col">
        <small className="text-xs text-secondary">{label}</small>
        <b className={`wrap-anywhere text-sm ${value ? "font-semibold text-on-surface" : "font-normal text-secondary"}`}>
          {value ?? empty}
        </b>
      </div>
    </div>
  )
}

const ghostBtn =
  "flex h-11 items-center justify-center gap-2 rounded-lg bg-surface-container-low px-3 text-sm font-semibold text-primary transition-colors hover:bg-primary-fixed/50"

export default function PatientPreview({ patient: p, todayIso, onClose, onSchedule, onTransfer }: Props) {
  const mine = !p.shared
  const meta = [p.age != null ? `${p.age} años` : null, p.gender, p.idNumber || "Sin cédula"].filter(Boolean) as string[]
  const next = p.nextAppointment

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start gap-3.5">
        <PatientAvatar fullName={p.fullName} size="lg" />
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
          <h2 className="font-headline text-xl font-extrabold leading-tight text-on-surface">{p.fullName}</h2>
          <span className="text-[13px] text-secondary">
            {meta.map((m, i) => (
              <span key={m}>
                {i > 0 && " · "}
                <span className="whitespace-nowrap">{m}</span>
              </span>
            ))}
          </span>
          <StatusChip status={p.status} />
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar resumen"
            className="-mr-1.5 -mt-1.5 grid h-11 w-11 shrink-0 place-items-center rounded-lg text-outline transition-colors hover:bg-surface-container-low hover:text-primary"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[22px]! leading-none">close</span>
          </button>
        )}
      </div>

      {p.shared && (
        <p className="flex items-center gap-2 rounded-xl bg-primary-fixed px-3 py-2.5 text-[13px] text-on-primary-fixed">
          <span aria-hidden="true" className="material-symbols-outlined text-base">group</span>
          <span>
            Te lo compartió <b>{p.shared.by}</b> · {p.shared.level === "edit" ? "Puede ver y editar" : "Puede ver"}
          </span>
        </p>
      )}

      {p.alerts.length > 0 && (
        <div className="flex flex-col gap-1.5">
          {p.alerts.map((a) => (
            <span key={a} className="flex items-center gap-2 rounded-xl bg-error-surface px-3 py-2 text-[13px] font-semibold text-error">
              <span aria-hidden="true" className="material-symbols-outlined text-base">warning</span>
              {a}
            </span>
          ))}
        </div>
      )}

      <div className="flex items-center gap-3 rounded-2xl bg-surface-container-low p-3.5">
        <span aria-hidden="true" className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-surface-container-lowest ${next ? "text-primary" : "text-secondary"}`}>
          <span className="material-symbols-outlined text-xl">calendar_month</span>
        </span>
        <div className="flex min-w-0 flex-1 flex-col">
          <small className="text-xs font-semibold text-secondary">Próxima cita</small>
          {next ? (
            <>
              <b className="text-[15px] font-bold text-on-surface">
                {relativeDay(next.date, todayIso)} · {time12(next.time)}
              </b>
              {next.reason && <span className="text-[13px] text-secondary">{next.reason}</span>}
            </>
          ) : (
            <b className="text-[15px] font-semibold text-on-surface">Sin cita agendada</b>
          )}
        </div>
        {!next && mine && (
          <button
            type="button"
            onClick={onSchedule}
            className="h-11 shrink-0 rounded-lg bg-surface-container-lowest px-3 text-sm font-semibold text-primary transition-colors hover:bg-primary-fixed/50"
          >
            Agendar
          </button>
        )}
      </div>

      {p.inProgress ? (
        <div className="flex flex-col gap-2 rounded-2xl border-2 border-outline-variant/40 p-3.5">
          <div className="flex items-center justify-between gap-2.5">
            <small className="text-xs font-semibold text-secondary">Tratamiento en curso</small>
            <span className="rounded-full bg-primary-fixed px-2.5 py-0.5 text-xs font-semibold text-primary">En curso</span>
          </div>
          <b className="text-[15px] font-bold text-on-surface">{p.inProgress}</b>
        </div>
      ) : (
        p.status === "first_visit_pending" && (
          <div className="flex flex-col gap-1 rounded-2xl bg-warning-surface p-3.5 text-on-warning-surface">
            <b className="text-sm">Todavía no tiene historia clínica</b>
            <span className="text-[13px]">Crea su primera historia cuando venga a consulta.</span>
          </div>
        )
      )}

      <div className="flex flex-col gap-3">
        <Fact icon="call" label="Teléfono" value={p.phone} empty="Sin registrar" />
        <Fact icon="mail" label="Correo" value={p.email} empty="Sin registrar" />
        <Fact icon="location_on" label="Clínica" value={p.clinicName} empty="Sin registrar" />
        <Fact icon="schedule" label="Última visita" value={p.lastVisit ? visitDateFull(p.lastVisit) : null} empty="Sin visitas" />
      </div>

      <div className="mt-0.5 flex flex-col gap-2.5">
        <Link
          href={`/patients/${p.id}`}
          className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-br from-primary to-primary-container px-4 text-sm font-semibold text-on-primary shadow-md transition-all hover:brightness-110 active:scale-[0.98]"
        >
          Abrir ficha completa
          <span aria-hidden="true" className="material-symbols-outlined text-xl">arrow_forward</span>
        </Link>
        {mine && (
          <div className="grid grid-cols-1 gap-2.5 min-[360px]:grid-cols-2">
            <button type="button" onClick={onSchedule} className={ghostBtn}>
              <span aria-hidden="true" className="material-symbols-outlined text-xl">calendar_month</span>
              Agendar cita
            </button>
            <button type="button" onClick={onTransfer} className={ghostBtn}>
              <span aria-hidden="true" className="material-symbols-outlined text-xl">swap_horiz</span>
              Traspasar
            </button>
          </div>
        )}
      </div>
    </div>
  )
}
