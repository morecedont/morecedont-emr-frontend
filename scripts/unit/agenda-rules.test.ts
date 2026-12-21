import { test } from "node:test"
import assert from "node:assert/strict"
import {
  GRID_ROWS,
  addDays,
  durationText,
  googleLine,
  markNotice,
  monthGrid,
  mondayOf,
  rangeTitle,
  relativeDay,
  rowOf,
  rowSpan,
  shortName,
  shortDate,
  snapTime,
  timeAgo,
  upcomingAppts,
  visualStatus,
  weekKicker,
  weekOf,
  weekSummary,
} from "../../src/lib/agenda-rules.ts"
import { fromVenezuela } from "../../src/lib/venezuela-time.ts"

const appt = (date: string, time: string, status: "scheduled" | "confirmed" | "completed" | "no_show" | "cancelled", duration = 60) => ({
  scheduled_at: fromVenezuela(date, time).toISOString(),
  duration_minutes: duration,
  status,
})

test("la semana va de lunes a domingo", () => {
  // 18 dic 2026 es viernes
  assert.equal(mondayOf("2026-12-18"), "2026-12-14")
  assert.equal(mondayOf("2026-12-20"), "2026-12-14") // domingo
  assert.equal(mondayOf("2026-12-21"), "2026-12-21") // lunes
  assert.deepEqual(weekOf("2026-12-18")[6], "2026-12-20")
  assert.equal(addDays("2026-12-31", 1), "2027-01-01")
})

test("el título de la semana junta los meses cuando cruza", () => {
  assert.equal(rangeTitle("week", "2026-12-18"), "14 – 20 de diciembre 2026")
  assert.equal(rangeTitle("week", "2026-12-30"), "28 dic – 3 ene 2027")
  assert.equal(rangeTitle("day", "2026-12-18"), "Viernes 18 de diciembre")
})

test("el resumen cuenta las citas y las que faltan por confirmar", () => {
  assert.equal(weekKicker("2026-12-18", "2026-12-16"), "Esta semana")
  assert.equal(weekKicker("2026-12-23", "2026-12-16"), "Semana del 21 de diciembre")
  assert.equal(weekSummary(4, 2, true), "4 citas esta semana · 2 por confirmar.")
  assert.equal(weekSummary(1, 1, true), "1 cita esta semana · 1 por confirmar.")
  assert.equal(weekSummary(3, 0, true), "3 citas esta semana.")
  assert.equal(weekSummary(0, 0, true), "No tienes citas esta semana.")
  assert.equal(weekSummary(0, 0, false), "Todavía no tienes citas agendadas.")
})

test("una cita abierta que ya terminó se ve 'Sin marcar'; el estado guardado no cambia", () => {
  const now = fromVenezuela("2026-12-18", "12:00")
  assert.equal(visualStatus(appt("2026-12-18", "10:00", "scheduled"), now), "unmarked")
  assert.equal(visualStatus(appt("2026-12-18", "10:00", "confirmed"), now), "unmarked")
  // Todavía no termina: 11:30 a 12:30 sigue abierta
  assert.equal(visualStatus(appt("2026-12-18", "11:30", "confirmed"), now), "confirmed")
  // Termina justo ahora: ya terminó
  assert.equal(visualStatus(appt("2026-12-18", "11:00", "scheduled"), now), "unmarked")
  // Las cerradas se ven como están
  assert.equal(visualStatus(appt("2026-12-18", "10:00", "completed"), now), "completed")
  assert.equal(visualStatus(appt("2026-12-18", "10:00", "no_show"), now), "no_show")
})

test("las canceladas no se dibujan", () => {
  const now = fromVenezuela("2026-12-18", "08:00")
  assert.equal(visualStatus(appt("2026-12-18", "10:00", "cancelled"), now), null)
})

test("Próximas: abiertas que no terminaron, en orden y máximo 4", () => {
  const now = fromVenezuela("2026-12-18", "12:00")
  const list = [
    appt("2026-12-18", "10:00", "scheduled"), // ya terminó
    appt("2026-12-18", "15:00", "confirmed"),
    appt("2026-12-19", "09:00", "completed"), // cerrada
    appt("2026-12-19", "10:00", "cancelled"),
    appt("2026-12-22", "09:00", "scheduled"),
    appt("2027-01-05", "09:00", "scheduled"), // otro mes
    appt("2027-01-06", "09:00", "scheduled"),
    appt("2027-01-07", "09:00", "scheduled"),
  ]
  const next = upcomingAppts(list, now, 4)
  assert.equal(next.length, 4)
  assert.deepEqual(
    next.map((a) => a.scheduled_at),
    [list[1], list[4], list[5], list[6]].map((a) => a.scheduled_at)
  )
})

test("Hoy, Mañana o el día", () => {
  assert.equal(relativeDay("2026-12-18", "2026-12-18"), "Hoy")
  assert.equal(relativeDay("2026-12-19", "2026-12-18"), "Mañana")
  assert.equal(relativeDay("2026-12-25", "2026-12-18"), "Vie 25")
})

test("la grilla va de 7:00 a 21:00 en filas de 5 minutos", () => {
  assert.equal(GRID_ROWS, 168)
  assert.equal(rowOf("07:00"), 1)
  assert.equal(rowOf("08:00"), 13)
  assert.equal(rowOf("06:00"), 1) // antes de las 7 se queda en la primera fila
  assert.equal(rowSpan("09:00", 45), 9)
  assert.equal(rowSpan("20:30", 120), 6) // no se sale de la grilla (hasta las 9 PM)
})

test("el horario libre se redondea a 15 minutos y no sale de la grilla", () => {
  assert.equal(snapTime(9 * 60 + 37), "09:30")
  assert.equal(snapTime(9 * 60 + 45), "09:45")
  assert.equal(snapTime(6 * 60), "07:00")
  assert.equal(snapTime(23 * 60), "20:45")
})

test("nombre corto en la semana", () => {
  assert.equal(shortName("María Fernanda Rondón"), "María F.")
  assert.equal(shortName("Gabriel"), "Gabriel")
})

test("el mini calendario dibuja semanas completas de lunes a domingo", () => {
  const dec = monthGrid("2026-12") // 1 dic es martes
  assert.equal(dec.length % 7, 0)
  assert.equal(dec[0], "2026-11-30")
  assert.equal(dec[dec.length - 1], "2027-01-03")
  // Un mes de 31 días que empieza en domingo ocupa 6 semanas
  const aug = monthGrid("2026-08") // 1 ago es sábado
  assert.equal(aug.length, 42)
  assert.equal(aug[aug.length - 1], "2026-09-06")
})

test("hace cuánto fue la última copia a Google", () => {
  const now = Date.parse("2026-12-18T12:00:00Z")
  assert.equal(timeAgo(now - 20_000, now), "hace un momento")
  assert.equal(timeAgo(now - 2 * 60_000, now), "hace 2 min")
  assert.equal(timeAgo(now - 3 * 3_600_000, now), "hace 3 h")
  assert.equal(timeAgo(now - 24 * 3_600_000, now), "hace 1 día")
  assert.equal(timeAgo(now - 4 * 86_400_000, now), "hace 4 días")
  assert.equal(shortDate("2026-12-03"), "3 dic 2026")
})

test("la duración se escribe corta", () => {
  assert.equal(durationText(30), "30 min")
  assert.equal(durationText(60), "1 h")
  assert.equal(durationText(90), "1 h 30 min")
  assert.equal(durationText(120), "2 h")
})

test("el detalle dice qué pasa con la copia en Google Calendar", () => {
  const synced = { gcal_sync_enabled: true, gcal_sync_status: "synced" }
  assert.equal(googleLine(synced, "on").text, "Copiada en tu Google Calendar")
  assert.equal(googleLine(synced, "on").tone, "ok")
  assert.equal(googleLine({ ...synced, gcal_sync_status: "error" }, "on").text, "Pendiente: se copia cuando reconectes")
  assert.equal(googleLine(synced, "broken").text, "Pendiente: se copia cuando reconectes")
  assert.equal(googleLine(synced, "off").text, "Sin copia: Google Calendar no está conectado")
  // Si se guardó con el switch apagado, eso manda sobre el estado de la conexión.
  assert.equal(googleLine({ ...synced, gcal_sync_enabled: false }, "broken").text, "No se copia a tu Google Calendar")
})

test("los avisos de marcar una cita nombran al paciente", () => {
  assert.equal(markNotice("confirmed", "María"), "Marcaste la cita de María como confirmada.")
  assert.equal(markNotice("completed", "María"), "Marcaste que María vino a la cita.")
  assert.equal(markNotice("no_show", "María"), "Marcaste que María no vino a la cita.")
})
