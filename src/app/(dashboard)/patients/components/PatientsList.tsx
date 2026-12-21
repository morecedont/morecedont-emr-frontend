"use client"

// Pacientes: la tarjeta con pestañas, filtros, filas y paginador, y el resumen del paciente
// elegido (columna a la derecha desde 1200 px; panel al tocar una fila en pantallas chicas).

import { useRouter, useSearchParams } from "next/navigation"
import Link from "next/link"
import { useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react"
import Modal from "@/components/shared/Modal"
import PatientAvatar from "@/components/shared/PatientAvatar"
import { useToast } from "@/components/shared/Toast"
import { relativeDay, time12 } from "@/lib/agenda-rules"
import { emptyKind, noResultsText, pageRange, rowSubtitle, visitDate } from "@/lib/patient-list-rules"
import type { PatientTab, StatusFilterValue } from "@/lib/patient-list-rules"
import type { PatientStatus } from "@/lib/patient-rules"
import type { Appointment } from "@/types/appointments"
import AppointmentModal, { type AppointmentModalTab } from "../../agenda/components/AppointmentModal"
import PatientsFilters from "./PatientsFilters"
import PatientPreview from "./PatientPreview"
import StatusChip from "./StatusChip"
import TransferPatientModal from "./TransferPatientModal"

export type PatientListRow = {
  id: string
  fullName: string
  email: string | null
  phone: string | null
  idNumber: string | null
  gender: string | null
  age: number | null
  status: PatientStatus
  clinicName: string | null
  /** Día ("yyyy-MM-dd", hora de Venezuela) de la última historia, borradores incluidos. */
  lastVisit: string | null
  hasVisits: boolean
  /** Título del tratamiento en curso (historia confirmada más reciente), si hay. */
  inProgress: string | null
  alerts: string[]
  nextAppointment: { date: string; time: string; reason: string | null } | null
  /** Solo en "Compartidos conmigo": quién lo compartió y con qué permiso. */
  shared: { by: string; level: "view" | "edit" } | null
}

type Props = {
  patients: PatientListRow[]
  tab: PatientTab
  mineTotal: number
  sharedTotal: number
  query: string
  clinics: { id: string; name: string }[]
  statusCounts: Record<StatusFilterValue, number>
  totalCount: number
  totalPages: number
  currentPage: number
  pageSize: number
  todayIso: string
  doctorId: string
  isGoogleConnected: boolean
  upcomingAppointments: Appointment[]
}

// Desde 1200 px el resumen va en una columna; debajo, en un panel.
const WIDE_QUERY = "(min-width: 1200px)"
const subscribeWide = (cb: () => void) => {
  const mq = window.matchMedia(WIDE_QUERY)
  mq.addEventListener("change", cb)
  return () => mq.removeEventListener("change", cb)
}
const useWide = () =>
  useSyncExternalStore(subscribeWide, () => window.matchMedia(WIDE_QUERY).matches, () => false)

const ctaPrimary =
  "inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-gradient-to-br from-primary to-primary-container px-5 text-sm font-semibold text-on-primary shadow-md transition-all hover:brightness-110 active:scale-[0.98]"
const ctaSoft =
  "inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-surface-container-low px-5 text-sm font-semibold text-primary transition-colors hover:bg-primary-fixed/50"

function EmptyBox({ icon, title, text, children }: { icon: string; title: string; text: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-5 py-12 text-center">
      <span aria-hidden="true" className="mb-1.5 grid h-16 w-16 place-items-center rounded-2xl bg-surface-container-low text-primary">
        <span className="material-symbols-outlined text-3xl">{icon}</span>
      </span>
      <b className="font-headline text-lg font-bold text-on-surface">{title}</b>
      <p className="mb-2 max-w-sm text-sm text-secondary">{text}</p>
      {children}
    </div>
  )
}

export default function PatientsList({
  patients,
  tab,
  mineTotal,
  sharedTotal,
  query,
  clinics,
  statusCounts,
  totalCount,
  totalPages,
  currentPage,
  pageSize,
  todayIso,
  doctorId,
  isGoogleConnected,
  upcomingAppointments,
}: Props) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const toast = useToast()
  const wide = useWide()
  const listRef = useRef<HTMLUListElement>(null)

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [panelId, setPanelId] = useState<string | null>(null)
  const [transfer, setTransfer] = useState<PatientListRow | null>(null)
  const [schedule, setSchedule] = useState<{ tab: AppointmentModalTab; patient: PatientListRow | null } | null>(null)

  // El primero de la lista queda elegido al entrar (o si el elegido ya no está en la página).
  const selected = patients.find((p) => p.id === selectedId) ?? patients[0] ?? null
  const panelPatient = !wide ? patients.find((p) => p.id === panelId) ?? null : null

  const kind = emptyKind({ tab, shown: patients.length, mineTotal, sharedTotal })
  const hideFilters = kind === "no-patients" || kind === "no-shared"

  function pick(id: string) {
    setSelectedId(id)
    if (!wide) setPanelId(id)
  }

  function onListKey(e: KeyboardEvent<HTMLUListElement>) {
    if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return
    const rows = Array.from(listRef.current?.querySelectorAll<HTMLButtonElement>("button[data-row]") ?? [])
    const i = rows.indexOf(document.activeElement as HTMLButtonElement)
    if (i < 0) return
    e.preventDefault()
    const next = rows[Math.max(0, Math.min(rows.length - 1, i + (e.key === "ArrowDown" ? 1 : -1)))]
    next.focus()
    if (wide) setSelectedId(next.dataset.row ?? null)
  }

  function goToPage(page: number) {
    const params = new URLSearchParams(searchParams.toString())
    if (page > 1) params.set("page", String(page))
    else params.delete("page")
    const qs = params.toString()
    router.push(qs ? `/patients?${qs}` : "/patients")
  }

  function clearFilters() {
    router.push(tab === "shared" ? "/patients?view=shared" : "/patients")
  }

  const openSchedule = (patient: PatientListRow | null, modalTab: AppointmentModalTab = "registered") => {
    setPanelId(null)
    setSchedule({ tab: modalTab, patient })
  }

  const showPreview = kind !== "no-patients" && kind !== "no-shared"

  return (
    <>
      <div className={`grid items-start gap-5 ${showPreview ? "min-[1200px]:grid-cols-[minmax(0,1fr)_24rem]" : ""}`}>
        <section aria-label="Lista de pacientes" className="@container flex min-w-0 flex-col rounded-3xl bg-surface-container-lowest shadow-sm">
          <PatientsFilters
            tab={tab}
            mineTotal={mineTotal}
            sharedTotal={sharedTotal}
            query={query}
            clinics={clinics}
            statusCounts={statusCounts}
            hideFilters={hideFilters}
          />

          {kind === "none" ? (
            <>
              <ul ref={listRef} onKeyDown={onListKey} aria-label="Pacientes" className="flex flex-col gap-0.5 px-1.5 pb-1 pt-1.5 sm:px-2.5">
                {patients.map((p) => {
                  const on = wide && selected?.id === p.id
                  const next = p.nextAppointment
                  return (
                    <li key={p.id}>
                      <button
                        type="button"
                        data-row={p.id}
                        aria-current={on}
                        onClick={() => pick(p.id)}
                        className={`group flex min-h-[4.25rem] w-full items-center gap-3 rounded-2xl p-2.5 text-left transition-colors sm:gap-3.5 sm:px-3 ${
                          on ? "bg-primary-fixed/60 ring-2 ring-inset ring-primary" : "hover:bg-surface-container-low"
                        }`}
                      >
                        <PatientAvatar fullName={p.fullName} size="md" />
                        <span className="flex min-w-0 flex-1 flex-col gap-1.5 @xl:flex-row @xl:items-center @xl:gap-3.5">
                          <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                            <b className="truncate text-[15px] font-semibold text-on-surface">{p.fullName}</b>
                            <small className="truncate text-[13px] text-secondary">
                              {rowSubtitle({ status: p.status, inProgress: p.inProgress, hasVisits: p.hasVisits })}
                              {p.lastVisit ? ` · Última visita ${visitDate(p.lastVisit, todayIso)}` : ""}
                            </small>
                          </span>
                          <span className="flex flex-wrap items-center gap-1.5 @xl:justify-end @xl:gap-2.5">
                            {next && (
                              <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-surface-container-low py-1 pl-2 pr-2.5 text-xs font-semibold text-primary group-hover:bg-surface-container-lowest">
                                <span aria-hidden="true" className="material-symbols-outlined text-sm">calendar_month</span>
                                {relativeDay(next.date, todayIso)} · {time12(next.time)}
                              </span>
                            )}
                            <StatusChip status={p.status} />
                          </span>
                        </span>
                        <span aria-hidden="true" className="material-symbols-outlined shrink-0 text-xl text-outline transition-transform group-hover:translate-x-0.5 group-hover:text-primary">
                          chevron_right
                        </span>
                      </button>
                    </li>
                  )
                })}
              </ul>

              <div className="flex items-center justify-between border-t border-outline-variant/30 px-4 py-2 text-[13px] text-secondary sm:px-5">
                <span>{pageRange(currentPage, pageSize, totalCount)}</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Página anterior"
                    disabled={currentPage <= 1}
                    onClick={() => goToPage(currentPage - 1)}
                    className="grid h-11 w-11 place-items-center rounded-lg text-secondary transition-colors hover:bg-surface-container-low disabled:opacity-40"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-xl">chevron_left</span>
                  </button>
                  <span aria-current="page" className="grid h-8 w-8 place-items-center rounded-xl bg-primary text-sm font-semibold text-on-primary">
                    {currentPage}
                  </span>
                  <button
                    type="button"
                    aria-label="Página siguiente"
                    disabled={currentPage >= totalPages}
                    onClick={() => goToPage(currentPage + 1)}
                    className="grid h-11 w-11 place-items-center rounded-lg text-secondary transition-colors hover:bg-surface-container-low disabled:opacity-40"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-xl">chevron_right</span>
                  </button>
                </div>
              </div>
            </>
          ) : kind === "no-patients" ? (
            <EmptyBox
              icon="group"
              title="Todavía no tienes pacientes"
              text="Registra tu primer paciente con su ficha completa, o agéndalo con una cita y completa la ficha cuando venga."
            >
              <div className="flex flex-wrap justify-center gap-2.5">
                <Link href="/patients/new" className={ctaPrimary}>
                  <span aria-hidden="true" className="material-symbols-outlined text-xl">add</span>
                  Nuevo paciente
                </Link>
                <button type="button" onClick={() => openSchedule(null, "new")} className={ctaSoft}>
                  <span aria-hidden="true" className="material-symbols-outlined text-xl">calendar_month</span>
                  Agendar paciente nuevo
                </button>
              </div>
            </EmptyBox>
          ) : kind === "no-shared" ? (
            <EmptyBox
              icon="group"
              title="Nadie ha compartido pacientes contigo"
              text="Cuando otro doctor te dé acceso a un paciente, aparecerá aquí."
            />
          ) : (
            <EmptyBox icon="search" title="Ningún paciente coincide" text={noResultsText(query)}>
              <button type="button" onClick={clearFilters} className={ctaSoft}>
                Limpiar búsqueda y filtros
              </button>
            </EmptyBox>
          )}
        </section>

        {showPreview && (
          <section
            aria-label="Resumen del paciente"
            aria-live="polite"
            className="sticky top-5 hidden rounded-3xl bg-surface-container-lowest p-5 shadow-sm min-[1200px]:block"
          >
            {selected ? (
              <PatientPreview
                patient={selected}
                todayIso={todayIso}
                onSchedule={() => openSchedule(selected)}
                onTransfer={() => setTransfer(selected)}
              />
            ) : (
              <div className="flex flex-col items-center gap-2 px-2.5 py-10 text-center">
                <span aria-hidden="true" className="mb-1.5 grid h-16 w-16 place-items-center rounded-2xl bg-surface-container-low text-primary">
                  <span className="material-symbols-outlined text-3xl">touch_app</span>
                </span>
                <b className="font-headline text-lg font-bold text-on-surface">Elige un paciente</b>
                <p className="max-w-64 text-sm text-secondary">Toca un paciente de la lista para ver su resumen aquí.</p>
              </div>
            )}
          </section>
        )}
      </div>

      {panelPatient && (
        <Modal open onClose={() => setPanelId(null)} title={`Resumen de ${panelPatient.fullName}`} placement="side" bare>
          <PatientPreview
            patient={panelPatient}
            todayIso={todayIso}
            onClose={() => setPanelId(null)}
            onSchedule={() => openSchedule(panelPatient)}
            onTransfer={() => {
              setPanelId(null)
              setTransfer(panelPatient)
            }}
          />
        </Modal>
      )}

      {transfer && (
        <TransferPatientModal patientId={transfer.id} patientName={transfer.fullName} onClose={() => setTransfer(null)} />
      )}

      {schedule && (
        <AppointmentModal
          key={`${schedule.tab}-${schedule.patient?.id ?? "new"}`}
          doctorId={doctorId}
          initialTab={schedule.tab}
          defaultDate={null}
          isGoogleConnected={isGoogleConnected}
          appointments={upcomingAppointments}
          initialPatient={
            schedule.patient
              ? {
                  id: schedule.patient.id,
                  full_name: schedule.patient.fullName,
                  id_number: schedule.patient.idNumber,
                  email: schedule.patient.email,
                }
              : null
          }
          onClose={() => setSchedule(null)}
          onSaved={(message) => {
            toast.success(message)
            setSchedule(null)
            router.refresh()
          }}
        />
      )}
    </>
  )
}
