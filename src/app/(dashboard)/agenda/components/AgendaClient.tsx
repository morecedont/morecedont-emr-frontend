"use client"

import { useEffect, useMemo, useRef, useState, useSyncExternalStore, useTransition } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { useToast } from "@/components/shared/Toast"
import { parseDateValue } from "@/components/shared/DatePicker"
import { cancelAppointment, setAppointmentStatus, syncPendingAppointments } from "@/lib/actions/appointments"
import { disconnectGoogle } from "@/lib/actions/google"
import { fromVenezuela, venezuelaDate, venezuelaParts } from "@/lib/venezuela-time"
import {
  addDays,
  dayName,
  dayNum,
  dow3,
  markNotice,
  monthOf,
  rangeTitle,
  shiftMonthKey,
  visibleAppts,
  weekKicker,
  weekOf,
  weekSummary,
} from "@/lib/agenda-rules"
import type { GoogleConnection } from "@/lib/google/calendar"
import type { Appointment } from "@/types/appointments"
import type { MarkableStatus } from "@/lib/appointment-rules"
import AppointmentDetail, { CancelAppointmentModal } from "./AppointmentDetail"
import AppointmentModal, { type AppointmentModalTab } from "./AppointmentModal"
import GoogleCard from "./GoogleCard"
import GoogleModals, { type GoogleModalKind } from "./GoogleModals"
import MiniCalendar from "./MiniCalendar"
import UpcomingList from "./UpcomingList"
import WeekGrid, { STATUS_LABEL } from "./WeekGrid"

type View = "week" | "day"

const WIDE_QUERY = "(min-width: 1024px)"
const subscribeWide = (cb: () => void) => {
  const mq = window.matchMedia(WIDE_QUERY)
  mq.addEventListener("change", cb)
  return () => mq.removeEventListener("change", cb)
}

interface AgendaClientProps {
  appointments: Appointment[]
  upcoming: Appointment[]
  /** Día que se ve, "yyyy-MM-dd". */
  date: string
  view: View
  /** Hora del servidor al renderizar: arranca el reloj sin diferencias con el navegador. */
  nowIso: string
  doctorId: string
  hasAnyAppointment: boolean
  googleConnection: GoogleConnection
  /** Meses "yyyy-MM" con datos cargados: moverse entre ellos no pide nada al servidor. */
  loadedMonths: string[]
}

const navBtn = "grid h-11 w-11 place-items-center rounded-lg text-secondary transition-colors hover:bg-surface-container-low"
const secondaryBtn =
  "flex h-11 items-center justify-center gap-2 rounded-lg border border-primary px-4 text-sm font-semibold text-primary transition-colors hover:bg-primary/5 disabled:opacity-50"
const primaryBtn =
  "flex h-11 items-center justify-center gap-2 rounded-lg bg-gradient-to-br from-primary to-primary-container px-5 text-sm font-semibold text-white shadow-md transition-all hover:brightness-110 active:scale-[0.98]"

const LEGEND = [
  { key: "confirmed", box: "bg-success-accent" },
  { key: "scheduled", box: "bg-amber-accent" },
  { key: "completed", box: "bg-outline-variant" },
  { key: "unmarked", box: "border border-outline bg-surface-container" },
  { key: "no_show", box: "bg-error" },
] as const

export default function AgendaClient({
  appointments,
  upcoming,
  date: propDate,
  view: propView,
  nowIso,
  doctorId,
  hasAnyAppointment,
  googleConnection,
  loadedMonths,
}: AgendaClientProps) {
  const router = useRouter()
  const toast = useToast()
  const searchParams = useSearchParams()
  const wide = useSyncExternalStore(
    subscribeWide,
    () => window.matchMedia(WIDE_QUERY).matches,
    () => true
  )

  // El día y la vista viven aquí para navegar sin pedirle nada al servidor mientras haya datos cargados.
  const [date, setDate] = useState(propDate)
  const [view, setView] = useState<View>(propView)
  const [seenProps, setSeenProps] = useState({ date: propDate, view: propView })
  if (seenProps.date !== propDate || seenProps.view !== propView) {
    setSeenProps({ date: propDate, view: propView })
    setDate(propDate)
    setView(propView)
  }
  const [miniMonth, setMiniMonth] = useState<string | null>(null)

  // "Ahora" corre cada minuto: la línea roja y "Sin marcar" se actualizan solos.
  const [now, setNow] = useState(() => new Date(nowIso))
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000)
    return () => clearInterval(timer)
  }, [])
  const today = venezuelaDate(now)

  const [modalTab, setModalTab] = useState<AppointmentModalTab | null>(null)
  const [selectedDate, setSelectedDate] = useState<Date | null>(null)
  const [defaultTime, setDefaultTime] = useState<string | null>(null)
  const [editingAppointment, setEditingAppointment] = useState<Appointment | null>(null)
  const [googleModal, setGoogleModal] = useState<GoogleModalKind | null>(null)
  // Detalle de la cita abierto (por id: al refrescar, se vuelve a leer su estado) y cita que se pregunta si cancelar.
  const [detailId, setDetailId] = useState<string | null>(null)
  const [cancelId, setCancelId] = useState<string | null>(null)
  const [isMarking, startMark] = useTransition()
  const [isCancelling, startCancel] = useTransition()
  const [isSyncing, startSync] = useTransition()
  const [isDisconnecting, startDisconnect] = useTransition()

  const effectiveView: View = wide ? view : "day"
  const days = effectiveView === "week" ? weekOf(date) : [date]
  const week = weekOf(date)

  // ── Navegación ────────────────────────────────────────────────────────────

  /** Va a un día y una vista. Devuelve true si tuvo que pedir datos al servidor. */
  function navigate(nextDate: string, nextView: View = view): boolean {
    setDate(nextDate)
    setView(nextView)
    setMiniMonth(null)
    const url = `/agenda?date=${nextDate}&view=${nextView}`
    const nextWeek = weekOf(nextDate)
    const covered = loadedMonths.includes(monthOf(nextWeek[0])) && loadedMonths.includes(monthOf(nextWeek[6])) && loadedMonths.includes(monthOf(nextDate))
    if (covered) {
      window.history.replaceState(null, "", url)
      return false
    }
    router.push(url)
    return true
  }

  function step(direction: -1 | 1) {
    navigate(addDays(date, direction * (effectiveView === "week" ? 7 : 1)))
  }

  function shiftMini(delta: number) {
    const next = shiftMonthKey(miniMonth ?? monthOf(date), delta)
    // Sin datos de ese mes: se va a él para cargarlos.
    if (!loadedMonths.includes(next)) navigate(`${next}-01`)
    else setMiniMonth(next)
  }

  // ── Citas ─────────────────────────────────────────────────────────────────

  function openNew() {
    setEditingAppointment(null)
    setSelectedDate(date >= today ? parseDateValue(date) : null)
    setDefaultTime(null)
    setModalTab("registered")
  }

  function openNewPatient() {
    setEditingAppointment(null)
    setSelectedDate(date >= today ? parseDateValue(date) : null)
    setDefaultTime(null)
    setModalTab("new")
  }

  /** Clic en un horario libre: Nueva cita con ese día y esa hora, salvo que ya haya pasado. */
  function openAt(day: string, time: string) {
    if (fromVenezuela(day, time).getTime() < now.getTime()) {
      toast.error("Ese horario ya pasó. Elige uno libre más adelante.")
      return
    }
    setEditingAppointment(null)
    setSelectedDate(parseDateValue(day))
    // La lista de horas del modal llega hasta las 8:00 PM.
    setDefaultTime(time <= "20:00" ? time : null)
    setModalTab("registered")
  }

  // Tocar una cita (en la grilla o en Próximas) abre su detalle.
  function openAppointment(appointment: Appointment) {
    setDetailId(appointment.id)
  }

  /** "Cambiar fecha u hora": el modal de Nueva cita con todo cargado y el paciente fijo. */
  function openEdit(appointment: Appointment) {
    setDetailId(null)
    setEditingAppointment(appointment)
    setSelectedDate(new Date(appointment.scheduled_at))
    setDefaultTime(null)
    setModalTab("registered")
  }

  function handleMark(appointment: Appointment, target: MarkableStatus) {
    startMark(async () => {
      const result = await setAppointmentStatus(appointment.id, target)
      if (result.error) {
        toast.error(result.error)
        return
      }
      router.refresh()
      toast.success(markNotice(target, appointment.patient.full_name.split(" ")[0]))
    })
  }

  function handleCancel(appointment: Appointment) {
    startCancel(async () => {
      const result = await cancelAppointment(appointment.id)
      if (result.error) {
        toast.error(result.error)
        return
      }
      setCancelId(null)
      router.refresh()
      const first = appointment.patient.full_name.split(" ")[0]
      toast.success(`Cancelaste la cita de ${first}.${appointment.patient.email ? ` Le avisamos a ${appointment.patient.email}.` : ""}`)
    })
  }

  function pickUpcoming(appointment: Appointment) {
    navigate(venezuelaParts(new Date(appointment.scheduled_at)).date, "day")
    openAppointment(appointment)
  }

  // ── Google Calendar ───────────────────────────────────────────────────────

  // Vuelta de Google: /agenda?google=connected&n=3 → aviso y se limpia la dirección.
  const handledFeedback = useRef<string | null>(null)
  useEffect(() => {
    const result = searchParams.get("google")
    if (!result || handledFeedback.current === searchParams.toString()) return
    handledFeedback.current = searchParams.toString()
    if (result === "connected") {
      const n = Number(searchParams.get("n")) || 0
      toast.success(
        n === 0
          ? "Conectaste Google Calendar."
          : n === 1
            ? "Conectaste Google Calendar. Copiamos tu cita próxima."
            : `Conectaste Google Calendar. Copiamos tus ${n} citas próximas.`
      )
    } else if (result === "scope_missing") {
      toast.error("Faltó el permiso de calendario. Vuelve a conectar y acepta el acceso a “Ver y editar eventos”.")
    } else {
      toast.error("No pudimos conectar Google Calendar. Intenta de nuevo.")
    }
    router.replace(`/agenda?date=${date}&view=${view}`)
  }, [searchParams, router, toast, date, view])

  function handleSync() {
    startSync(async () => {
      const result = await syncPendingAppointments()
      setGoogleModal(null)
      router.refresh()
      if (result.failed > 0) {
        toast.error(`No pudimos copiar ${result.failed === 1 ? "1 cita" : `${result.failed} citas`}. Intenta de nuevo.`)
      } else {
        toast.success("Tu Google Calendar está al día.")
      }
    })
  }

  function handleDisconnect() {
    startDisconnect(async () => {
      const result = await disconnectGoogle()
      setGoogleModal(null)
      if (result.error) {
        toast.error(result.error)
        return
      }
      router.refresh()
      toast.success("Desconectaste Google Calendar.")
    })
  }

  // ── Lo que se muestra ─────────────────────────────────────────────────────

  const shown = useMemo(() => visibleAppts(appointments), [appointments])
  const findAppt = (id: string | null) => (id ? [...appointments, ...upcoming].find((a) => a.id === id) ?? null : null)
  const detail = findAppt(detailId)
  const cancelling = findAppt(cancelId)
  const busyDays = useMemo(() => new Set(shown.map((a) => venezuelaParts(new Date(a.scheduled_at)).date)), [shown])
  const weekAppts = shown.filter((a) => week.includes(venezuelaParts(new Date(a.scheduled_at)).date))
  const pending = weekAppts.filter((a) => a.status === "scheduled").length
  const showsToday = days.includes(today)
  const todayDisabled = showsToday && (effectiveView === "week" || date === today)
  const unit = effectiveView === "week" ? "Semana" : "Día"

  return (
    <div className="flex flex-col gap-6 p-4 pb-28 sm:p-6 md:pb-6">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <span className="text-xs font-bold uppercase tracking-wider text-secondary">{weekKicker(date, today)}</span>
          <h1 className="font-headline text-2xl font-bold text-on-surface">Agenda</h1>
          <p className="text-sm text-secondary">{weekSummary(weekAppts.length, pending, hasAnyAppointment)}</p>
        </div>
        <div className="hidden items-center gap-2 md:flex">
          <button type="button" onClick={openNewPatient} className={secondaryBtn}>
            <span aria-hidden="true" className="material-symbols-outlined text-lg">
              person_add
            </span>
            Paciente nuevo
          </button>
          <button type="button" onClick={openNew} className={primaryBtn}>
            <span aria-hidden="true" className="material-symbols-outlined text-lg">
              add
            </span>
            Nueva cita
          </button>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_18rem] xl:items-start">
        <section className="overflow-hidden rounded-xl border border-outline-variant/10 bg-surface-container-lowest shadow-sm" aria-label="Agenda">
          {/* Barra: Hoy, flechas, título y Día / Semana */}
          <div className="flex flex-wrap items-center gap-2 border-b border-outline-variant/20 px-3 py-2">
            <button
              type="button"
              onClick={() => navigate(today)}
              disabled={todayDisabled}
              className="flex h-11 items-center rounded-lg border border-outline-variant px-4 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container-low disabled:opacity-50"
            >
              Hoy
            </button>
            <div className="flex items-center">
              <button type="button" onClick={() => step(-1)} aria-label={`${unit} anterior`} className={navBtn}>
                <span aria-hidden="true" className="material-symbols-outlined">
                  chevron_left
                </span>
              </button>
              <button type="button" onClick={() => step(1)} aria-label={`${unit} siguiente`} className={navBtn}>
                <span aria-hidden="true" className="material-symbols-outlined">
                  chevron_right
                </span>
              </button>
            </div>
            <h2 aria-live="polite" className="flex-1 whitespace-nowrap font-headline text-base font-bold text-on-surface">
              {rangeTitle(effectiveView, date)}
            </h2>
            <div className="hidden items-center rounded-lg bg-surface-container-low p-1 lg:flex" role="group" aria-label="Vista">
              {(["day", "week"] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  aria-pressed={view === v}
                  onClick={() => navigate(date, v)}
                  className={`h-11 rounded-lg px-4 text-sm font-semibold transition-colors ${
                    view === v ? "bg-surface-container-lowest text-primary shadow-sm" : "text-secondary hover:text-on-surface"
                  }`}
                >
                  {v === "day" ? "Día" : "Semana"}
                </button>
              ))}
            </div>
          </div>

          {/* Celular y tablet: la franja de los 7 días */}
          <div className="grid grid-cols-7 border-b border-outline-variant/20 lg:hidden" role="group" aria-label="Días de la semana">
            {week.map((day) => {
              const busy = busyDays.has(day)
              const selected = day === date
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => navigate(day, "day")}
                  aria-current={selected ? "date" : undefined}
                  aria-label={`${dayName(day)} ${dayNum(day)}${busy ? ", con citas" : ""}`}
                  className="flex h-auto min-h-14 flex-col items-center justify-center gap-0.5 py-2"
                >
                  <span className={`text-xs font-bold uppercase ${day === today ? "text-primary" : "text-secondary"}`}>{dow3(day)}</span>
                  <span
                    className={`grid h-8 w-8 place-items-center rounded-full text-sm font-bold ${
                      selected ? "bg-primary text-on-primary" : day === today ? "bg-primary-fixed text-primary" : "text-on-surface"
                    }`}
                  >
                    {dayNum(day)}
                  </span>
                  <span aria-hidden="true" className={`h-1 w-1 rounded-full ${busy ? (selected ? "bg-primary" : "bg-outline") : "bg-transparent"}`} />
                </button>
              )
            })}
          </div>

          <WeekGrid
            days={days}
            appointments={shown}
            today={today}
            now={now}
            hasAnyAppointment={hasAnyAppointment}
            scrollKey={`${effectiveView}-${date}`}
            onSlotClick={openAt}
            onAppointmentClick={openAppointment}
            onDayClick={(day) => navigate(day, "day")}
            onNewAppointment={openNew}
          />
        </section>

        <aside className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:sticky xl:top-4 xl:grid-cols-1">
          <MiniCalendar
            month={miniMonth ?? monthOf(date)}
            today={today}
            busyDays={busyDays}
            rangeStart={days[0]}
            rangeEnd={days[days.length - 1]}
            onShiftMonth={shiftMini}
            onPick={(day) => navigate(day, "day")}
          />
          <UpcomingList items={upcoming} today={today} onPick={pickUpcoming} />
          <div className="md:col-span-2 xl:col-span-1">
            <GoogleCard
            connection={googleConnection}
            now={now}
            syncing={isSyncing}
            onConnect={() => setGoogleModal("connect")}
            onManage={() => setGoogleModal("manage")}
            onSync={handleSync}
            />
          </div>
          <ul className="flex flex-wrap gap-x-4 gap-y-2 px-1 text-xs text-secondary md:col-span-2 xl:col-span-1" aria-label="Qué significa cada color">
            {LEGEND.map(({ key, box }) => (
              <li key={key} className="flex items-center gap-1.5">
                <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ${box}`} />
                {STATUS_LABEL[key]}
              </li>
            ))}
          </ul>
        </aside>
      </div>

      {/* Botones flotantes en el celular */}
      <button
        type="button"
        onClick={openNewPatient}
        aria-label="Agendar paciente nuevo"
        className="fixed bottom-24 right-6 z-40 flex h-14 w-14 items-center justify-center rounded-full border border-primary bg-surface-container-lowest text-primary shadow-xl transition-transform active:scale-90 md:hidden"
      >
        <span aria-hidden="true" className="material-symbols-outlined text-2xl">
          person_add
        </span>
      </button>
      <button
        type="button"
        onClick={openNew}
        aria-label="Agendar cita nueva"
        className="fixed bottom-6 right-6 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-on-primary shadow-xl transition-transform active:scale-90 md:hidden"
      >
        <span aria-hidden="true" className="material-symbols-outlined text-2xl">
          add
        </span>
      </button>

      {modalTab && (
        <AppointmentModal
          key={editingAppointment?.id ?? `${modalTab}-${selectedDate?.toISOString() ?? "new"}-${defaultTime ?? ""}`}
          doctorId={doctorId}
          initialTab={modalTab}
          defaultDate={selectedDate}
          defaultTime={defaultTime}
          isGoogleConnected={googleConnection.status === "on"}
          appointment={editingAppointment}
          appointments={appointments}
          onClose={() => setModalTab(null)}
          onSaved={(message, savedDate) => {
            toast.success(message)
            // La agenda salta a la semana de la cita; si hubo que pedir datos, ya se recargan.
            const reloaded = savedDate ? navigate(savedDate) : false
            if (!reloaded) router.refresh()
          }}
        />
      )}

      {detail && (
        <AppointmentDetail
          appointment={detail}
          now={now}
          googleStatus={googleConnection.status}
          busy={isMarking}
          onClose={() => setDetailId(null)}
          onMark={(target) => handleMark(detail, target)}
          onEdit={() => openEdit(detail)}
          onCancel={() => {
            setDetailId(null)
            setCancelId(detail.id)
          }}
        />
      )}

      {cancelling && (
        <CancelAppointmentModal
          appointment={cancelling}
          googleStatus={googleConnection.status}
          busy={isCancelling}
          onClose={() => setCancelId(null)}
          onConfirm={() => handleCancel(cancelling)}
        />
      )}

      <GoogleModals
        modal={googleModal}
        connection={googleConnection}
        now={now}
        syncing={isSyncing}
        disconnecting={isDisconnecting}
        onClose={() => setGoogleModal(null)}
        onSync={handleSync}
        onAskDisconnect={() => setGoogleModal("disconnect")}
        onDisconnect={handleDisconnect}
      />
    </div>
  )
}
