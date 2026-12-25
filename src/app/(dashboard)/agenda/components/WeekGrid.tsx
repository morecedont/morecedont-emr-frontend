"use client"

// Semana (7 días) o día (1) por horas, de 7:00 AM a 9:00 PM.
// Cada día es una columna de 168 filas de 5 minutos: la cita, el horario libre que
// aparece al pasar el mouse y la línea de "ahora" se ubican con row-start-N y
// row-span-N (las clases se generan en globals.css, `@source inline`).
// Todo en la hora de Venezuela.

import { useLayoutEffect, useMemo, useRef, useState } from "react"
import { fromVenezuela, venezuelaParts } from "@/lib/venezuela-time"
import {
  GRID_END_HOUR,
  GRID_START_HOUR,
  dayName,
  dayNum,
  dayOfWeek,
  dow3,
  endOf,
  hour12,
  minutesOf,
  rowOf,
  rowSpan,
  shortName,
  snapTime,
  time12,
  visualStatus,
  type VisualStatus,
} from "@/lib/agenda-rules"
import type { Appointment } from "@/types/appointments"

const HOURS = Array.from({ length: GRID_END_HOUR - GRID_START_HOUR }, (_, i) => GRID_START_HOUR + i)
const DAY_MINUTES = (GRID_END_HOUR - GRID_START_HOUR) * 60

export const STATUS_LABEL: Record<VisualStatus, string> = {
  confirmed: "Confirmada",
  scheduled: "Agendada",
  completed: "Completada",
  no_show: "No vino",
  unmarked: "Sin marcar",
}

/** Colores de cada estado: fondo, texto y borde izquierdo. */
export const STATUS_BOX: Record<VisualStatus, string> = {
  confirmed: "bg-success-container text-success border-l-success-accent",
  scheduled: "bg-warning-container text-on-warning-surface border-l-amber-accent",
  completed: "bg-surface-container text-on-surface-variant border-l-outline-variant",
  no_show: "bg-error-container text-on-error-container border-l-error",
  // Rayada: una cita que ya terminó y nadie marcó.
  unmarked:
    "border border-outline-variant border-l-outline text-on-surface-variant bg-surface-container-lowest bg-[repeating-linear-gradient(135deg,var(--color-surface-container)_0,var(--color-surface-container)_6px,transparent_6px,transparent_12px)]",
}

export const STATUS_CHIP: Record<VisualStatus, string> = {
  confirmed: "bg-success-surface text-success",
  scheduled: "bg-warning-surface text-warning",
  completed: "bg-surface-container-highest text-secondary",
  no_show: "bg-error-surface text-error",
  unmarked: "bg-surface-container-lowest text-secondary border border-outline-variant",
}

// La columna del día se divide en 6 para repartir las citas que se cruzan:
// 1 carril = 6 columnas, 2 carriles = 3 y 3 carriles = 2 cada uno.
const COL_START = ["col-start-1", "col-start-2", "col-start-3", "col-start-4", "col-start-5", "col-start-6"] as const
const COL_SPAN = { 1: "col-span-6", 2: "col-span-3", 3: "col-span-2" } as const

type Placed = { appt: Appointment; status: VisualStatus; time: string; end: string; lane: number; lanes: 1 | 2 | 3 }

/**
 * Reparte en carriles (máx. 3) solo las citas que se cruzan entre sí: una cita que
 * no se cruza con ninguna ocupa todo el ancho de su día.
 */
function placeDay(appts: Appointment[], now: Date): Placed[] {
  const sorted = [...appts].sort((a, b) => a.scheduled_at.localeCompare(b.scheduled_at))
  const placed: Placed[] = []
  let cluster: Placed[] = []
  let laneEnds: number[] = []
  let clusterEnd = 0

  const closeCluster = () => {
    const lanes = Math.min(Math.max(laneEnds.length, 1), 3) as 1 | 2 | 3
    for (const p of cluster) p.lanes = lanes
    placed.push(...cluster)
    cluster = []
    laneEnds = []
  }

  for (const appt of sorted) {
    const status = visualStatus(appt, now)
    if (!status) continue
    const start = new Date(appt.scheduled_at).getTime()
    if (cluster.length > 0 && start >= clusterEnd) closeCluster()
    let lane = laneEnds.findIndex((end) => end <= start)
    if (lane === -1) lane = laneEnds.length
    lane = Math.min(lane, 2)
    const end = endOf(appt).getTime()
    laneEnds[lane] = Math.max(laneEnds[lane] ?? 0, end)
    clusterEnd = cluster.length === 0 ? end : Math.max(clusterEnd, end)
    cluster.push({
      appt,
      status,
      time: venezuelaParts(new Date(appt.scheduled_at)).time,
      end: venezuelaParts(endOf(appt)).time,
      lane,
      lanes: 1,
    })
  }
  if (cluster.length > 0) closeCluster()
  return placed
}

interface WeekGridProps {
  /** Los días que se ven: 7 (semana) o 1 (día), como "yyyy-MM-dd". */
  days: string[]
  appointments: Appointment[]
  today: string
  now: Date
  /** El doctor tiene alguna cita (en cualquier fecha). Sin ninguna, se muestra "Tu agenda está libre". */
  hasAnyAppointment: boolean
  /** Cambia al navegar: la grilla vuelve a arrancar cerca de la primera cita. */
  scrollKey: string
  onSlotClick: (day: string, time: string) => void
  onAppointmentClick: (appointment: Appointment) => void
  onDayClick: (day: string) => void
  onNewAppointment: () => void
}

export default function WeekGrid({
  days,
  appointments,
  today,
  now,
  hasAnyAppointment,
  scrollKey,
  onSlotClick,
  onAppointmentClick,
  onDayClick,
  onNewAppointment,
}: WeekGridProps) {
  const single = days.length === 1
  const scrollRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const [ghost, setGhost] = useState<{ day: string; time: string } | null>(null)

  const nowParts = venezuelaParts(now)
  const nowMin = minutesOf(nowParts.time)
  const showNow = days.includes(today) && nowMin >= GRID_START_HOUR * 60 && nowMin < GRID_END_HOUR * 60

  const byDay = useMemo(() => {
    const map = new Map<string, Appointment[]>()
    for (const appt of appointments) {
      const day = venezuelaParts(new Date(appt.scheduled_at)).date
      const list = map.get(day)
      if (list) list.push(appt)
      else map.set(day, [appt])
    }
    return map
  }, [appointments])

  const empty = days.every((d) => !(byDay.get(d) ?? []).some((a) => a.status !== "cancelled"))

  // Al abrir o navegar, la grilla arranca cerca de la primera cita (o de ahora).
  useLayoutEffect(() => {
    const scroller = scrollRef.current
    const body = bodyRef.current
    if (!scroller || !body) return
    const starts = days.flatMap((d) =>
      (byDay.get(d) ?? []).filter((a) => a.status !== "cancelled").map((a) => minutesOf(venezuelaParts(new Date(a.scheduled_at)).time))
    )
    const first = starts.length ? Math.min(...starts) : null
    const live = days.includes(today) ? minutesOf(venezuelaParts(new Date()).time) : null
    const anchor = Math.min(first ?? live ?? 8 * 60, live ?? 24 * 60) - 75
    const fraction = Math.max(0, anchor - GRID_START_HOUR * 60) / DAY_MINUTES
    scroller.scrollTop = fraction * body.offsetHeight
    // Solo al navegar: la hora que corre cada minuto no debe mover el scroll.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scrollKey])

  function slotAt(e: React.MouseEvent<HTMLDivElement>): string {
    const rect = e.currentTarget.getBoundingClientRect()
    const minutes = GRID_START_HOUR * 60 + ((e.clientY - rect.top) / rect.height) * DAY_MINUTES
    return snapTime(minutes)
  }

  const cols = single ? "grid-cols-[4.5rem_minmax(0,1fr)]" : "grid-cols-[4.5rem_repeat(7,minmax(0,1fr))]"

  return (
    <div className="relative">
      <div ref={scrollRef} className="h-[calc(100dvh-17rem)] min-h-96 overflow-y-auto">
        {/* Encabezado de los días */}
        <div className={`sticky top-0 z-20 grid ${cols} border-b border-outline-variant/30 bg-surface-container-lowest ${single ? "max-lg:hidden" : ""}`}>
          <span />
          {days.map((day) => {
            const isToday = day === today
            const count = (byDay.get(day) ?? []).filter((a) => a.status !== "cancelled").length
            const label = `${dayName(day)} ${dayNum(day)}, ${count === 1 ? "1 cita" : `${count} citas`}`
            const inner = (
              <>
                <span className={`text-xs font-bold uppercase tracking-wider ${isToday ? "text-primary" : "text-secondary"}`}>{dow3(day)}</span>
                <span
                  className={`grid h-9 w-9 place-items-center rounded-full font-headline text-lg font-bold ${
                    isToday ? "bg-primary text-on-primary" : "text-on-surface"
                  }`}
                >
                  {dayNum(day)}
                </span>
              </>
            )
            return single ? (
              <div key={day} className="flex flex-col items-center gap-1 py-2" aria-label={label}>
                {inner}
              </div>
            ) : (
              <button
                key={day}
                type="button"
                onClick={() => onDayClick(day)}
                aria-label={`Ver el ${label}`}
                className="flex h-auto min-h-11 flex-col items-center gap-1 py-2 transition-colors hover:bg-surface-container-low"
              >
                {inner}
              </button>
            )
          })}
        </div>

        {/* Cuerpo: eje de horas + una columna por día */}
        <div ref={bodyRef} className={`relative grid ${cols} h-224`}>
          {/* Eje de horas */}
          <div className="grid grid-rows-[repeat(168,minmax(0,1fr))]" aria-hidden="true">
            {HOURS.slice(1).map((h) => (
              <span
                key={h}
                className={`row-start-${(h - GRID_START_HOUR) * 12 + 1} -translate-y-1/2 self-start pr-2 text-right text-xs font-medium text-secondary`}
              >
                {hour12(h)}
              </span>
            ))}
            {showNow && (
              <span
                className={`row-start-${rowOf(nowParts.time)} z-10 -translate-y-1/2 self-start justify-self-end rounded bg-error px-1 text-[10px] font-bold text-on-error`}
              >
                {time12(nowParts.time)}
              </span>
            )}
          </div>

          {days.map((day) => {
            const isToday = day === today
            const past = day < today
            const weekend = dayOfWeek(day) === 0 || dayOfWeek(day) === 6
            const placed = placeDay(byDay.get(day) ?? [], now)
            const ghostHere = ghost && ghost.day === day ? ghost : null
            const ghostPast = ghostHere ? fromVenezuela(day, ghostHere.time).getTime() < now.getTime() : false
            return (
              <div
                key={day}
                data-day={day}
                onMouseMove={(e) => {
                  const time = slotAt(e)
                  setGhost((g) => (g && g.day === day && g.time === time ? g : { day, time }))
                }}
                onMouseLeave={() => setGhost(null)}
                onClick={(e) => onSlotClick(day, slotAt(e))}
                className={`relative border-l border-outline-variant/30 ${
                  past ? "bg-surface-container-low/70" : isToday ? "bg-primary-fixed/15" : weekend ? "bg-surface-container-low/30" : ""
                }`}
              >
                {/* Líneas de cada hora */}
                <div className="pointer-events-none absolute inset-0 flex flex-col" aria-hidden="true">
                  {HOURS.map((h) => (
                    <div key={h} className="h-16 border-t border-outline-variant/20 first:border-t-0" />
                  ))}
                </div>

                {/* Citas, horario libre y línea de ahora */}
                <div className={`pointer-events-none absolute inset-0 grid grid-rows-[repeat(168,minmax(0,1fr))] grid-cols-6`}>
                  {ghostHere && (
                    <div
                      aria-hidden="true"
                      className={`row-start-${rowOf(ghostHere.time)} row-span-6 col-span-6 mx-0.5 flex items-start rounded-lg border border-dashed px-2 py-1 text-xs font-bold ${
                        ghostPast
                          ? "border-outline-variant bg-surface-container/60 text-outline"
                          : "border-primary/50 bg-primary/5 text-primary"
                      }`}
                    >
                      {ghostPast ? "Ya pasó" : `+ ${time12(ghostHere.time)}`}
                    </div>
                  )}

                  {placed.map(({ appt, status, time, end, lane, lanes }) => {
                    const span = rowSpan(time, appt.duration_minutes)
                    const compact = span < 9
                    const reason = appt.treatment_type ?? "Sin motivo"
                    return (
                      <button
                        key={appt.id}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          onAppointmentClick(appt)
                        }}
                        aria-label={`${time12(time)} a ${time12(end)}, ${appt.patient.full_name}, ${reason}, ${STATUS_LABEL[status]}`}
                        title={`${appt.patient.full_name} · ${reason}`}
                        className={`pointer-events-auto row-start-${rowOf(time)} row-span-${span} ${COL_START[lane * (6 / lanes)]} ${COL_SPAN[lanes]} mx-0.5 flex h-auto min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border-l-4 px-2 py-1 text-left text-xs transition-[filter] hover:brightness-95 focus-visible:z-10 ${STATUS_BOX[status]} ${
                          past && status !== "unmarked" ? "opacity-75" : ""
                        }`}
                      >
                        {single ? (
                          <>
                            <span className="flex min-w-0 items-center justify-between gap-2">
                              <b className={`truncate text-sm ${status === "no_show" ? "line-through" : ""}`}>{appt.patient.full_name}</b>
                              <span className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${STATUS_CHIP[status]}`}>
                                {STATUS_LABEL[status]}
                              </span>
                            </span>
                            {!compact && (
                              <span className="mt-0.5 truncate">
                                {time12(time)} – {time12(end)} · {reason} · {appt.clinic.name}
                              </span>
                            )}
                            {compact && (
                              <span className="truncate">
                                {time12(time)} · {reason}
                              </span>
                            )}
                          </>
                        ) : compact ? (
                          <span className="truncate">
                            <b className={status === "no_show" ? "line-through" : ""}>{shortName(appt.patient.full_name)}</b> · {time12(time)}
                          </span>
                        ) : (
                          <>
                            <b className={`truncate ${status === "no_show" ? "line-through" : ""}`}>{shortName(appt.patient.full_name)}</b>
                            <span className="truncate">{time12(time)}</span>
                            <span className="truncate opacity-80">{reason}</span>
                          </>
                        )}
                      </button>
                    )
                  })}

                  {isToday && showNow && (
                    <div
                      aria-hidden="true"
                      className={`relative row-start-${rowOf(nowParts.time)} col-span-6 z-10 self-start border-t-2 border-error before:absolute before:-left-1 before:-top-1.5 before:h-2 before:w-2 before:rounded-full before:bg-error`}
                    />
                  )}
                </div>
              </div>
            )
          })}
        </div>
      </div>

      {/* Sin citas en lo que se ve */}
      {empty && (
        <div className="pointer-events-none absolute inset-x-0 top-24 flex justify-center px-4">
          {!hasAnyAppointment ? (
            <div className="pointer-events-auto flex max-w-sm flex-col items-center gap-2 rounded-xl border border-outline-variant/30 bg-surface-container-lowest p-6 text-center shadow-lg">
              <span aria-hidden="true" className="material-symbols-outlined grid h-12 w-12 place-items-center rounded-full bg-primary-fixed text-primary">
                calendar_month
              </span>
              <b className="font-headline text-lg text-on-surface">Tu agenda está libre</b>
              <span className="text-sm text-secondary">Agenda tu primera cita con el botón o haciendo clic en cualquier horario.</span>
              <button
                type="button"
                onClick={onNewAppointment}
                className="mt-2 flex h-11 items-center justify-center gap-2 rounded-lg bg-gradient-to-br from-primary to-primary-container px-6 text-sm font-semibold text-white shadow-md transition-all hover:brightness-110 active:scale-[0.98]"
              >
                <span aria-hidden="true" className="material-symbols-outlined text-lg">
                  add
                </span>
                Nueva cita
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center rounded-xl bg-surface-container-lowest/90 px-4 py-3 text-center shadow-sm">
              <b className="text-sm text-on-surface">{single ? "Día libre" : "Semana libre"}</b>
              <span className="text-xs text-secondary">Haz clic en un horario para agendar.</span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

