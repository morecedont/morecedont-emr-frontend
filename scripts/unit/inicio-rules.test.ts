// Prueba de src/lib/inicio-rules.ts: npm run test:unit (node --test, sin dependencias).
import { test } from "node:test"
import assert from "node:assert/strict"
import { dayLabel, dayLine, firstName, greeting, greetingLine, nextLabel, time12, todayLine, toMinutes } from "../../src/lib/inicio-rules.ts"

const m = toMinutes
const appt = (start: string, end: string) => ({ start: m(start), end: m(end) })

test("el saludo cambia según la hora", () => {
  assert.equal(greeting("04:59"), "Buenas noches")
  assert.equal(greeting("05:00"), "Buenos días")
  assert.equal(greeting("11:59"), "Buenos días")
  assert.equal(greeting("12:00"), "Buenas tardes")
  assert.equal(greeting("18:59"), "Buenas tardes")
  assert.equal(greeting("19:00"), "Buenas noches")
  assert.equal(greeting("00:30"), "Buenas noches")
})

test("la hora va en 12 horas", () => {
  assert.equal(time12("00:05"), "12:05 AM")
  assert.equal(time12("09:00"), "9:00 AM")
  assert.equal(time12("12:00"), "12:00 PM")
  assert.equal(time12("15:30"), "3:30 PM")
})

test("la fecha va con el día de la semana y sin año", () => {
  assert.equal(dayLine("2026-12-19"), "Sábado 19 de diciembre")
  assert.equal(dayLine("2026-01-04"), "Domingo 4 de enero")
})

test("sin citas hoy", () => {
  assert.equal(todayLine([], m("10:00")), "No tienes citas hoy.")
})

test("antes de la primera cita", () => {
  assert.equal(todayLine([appt("09:00", "09:45")], m("07:00")), "Tienes 1 cita hoy. La primera, a las 9:00 AM.")
  assert.equal(
    todayLine([appt("09:00", "09:45"), appt("11:00", "11:45")], m("07:00")),
    "Tienes 2 citas hoy. La primera, a las 9:00 AM.",
  )
})

test("con una cita en curso", () => {
  const day = [appt("09:00", "09:45"), appt("11:00", "11:45")]
  assert.equal(todayLine(day, m("09:20")), "En curso: tu cita de las 9:00 AM. Próxima: 11:00 AM.")
  assert.equal(todayLine(day, m("11:00")), "En curso: tu cita de las 11:00 AM. Es la última.")
})

test("entre citas queda la próxima", () => {
  const day = [appt("09:00", "09:45"), appt("11:00", "11:45"), appt("15:30", "16:00")]
  assert.equal(todayLine(day, m("10:00")), "Te quedan 2 citas hoy. Próxima: 11:00 AM.")
  assert.equal(todayLine([appt("09:00", "09:45"), appt("11:00", "11:45")], m("10:59")), "Te queda 1 cita hoy. Próxima: 11:00 AM.")
})

test("una cita termina en el minuto en que acaba", () => {
  const day = [appt("09:00", "09:45")]
  assert.equal(todayLine(day, m("09:44")), "En curso: tu cita de las 9:00 AM. Es la última.")
  assert.equal(todayLine(day, m("09:45")), "Terminaste tu cita de hoy.")
})

test("ya terminaste", () => {
  assert.equal(todayLine([appt("09:00", "09:45"), appt("11:00", "11:45")], m("13:00")), "Terminaste tus 2 citas de hoy.")
})

test("las citas desordenadas se ordenan", () => {
  assert.equal(
    todayLine([appt("15:30", "16:00"), appt("09:00", "09:45")], m("07:00")),
    "Tienes 2 citas hoy. La primera, a las 9:00 AM.",
  )
})

test("etiqueta de la cita próxima del menú", () => {
  assert.equal(dayLabel("2026-12-19", "2026-12-19"), "Hoy")
  assert.equal(dayLabel("2026-12-20", "2026-12-19"), "Mañana")
  assert.equal(dayLabel("2026-12-21", "2026-12-19"), "Lun 21")
  assert.equal(nextLabel("2026-12-19", "11:00", "2026-12-19"), "Hoy 11:00 AM")
  assert.equal(nextLabel("2026-12-21", "10:00", "2026-12-19"), "Lun 21 10:00 AM")
})

test("mañana funciona al cambiar de mes y de año", () => {
  assert.equal(dayLabel("2026-12-01", "2026-11-30"), "Mañana")
  assert.equal(dayLabel("2027-01-01", "2026-12-31"), "Mañana")
})

test("el saludo lleva el primer nombre de la cuenta", () => {
  assert.equal(firstName("María González"), "María")
  assert.equal(firstName("  Luis   Alfredo Maestre "), "Luis")
  assert.equal(firstName("Ana"), "Ana")
  assert.equal(greetingLine("09:00", "María González"), "Buenos días, María")
  assert.equal(greetingLine("15:00", "María González"), "Buenas tardes, María")
  assert.equal(greetingLine("21:00", "María González"), "Buenas noches, María")
})

test("sin nombre el saludo es solo el de la hora", () => {
  assert.equal(firstName(""), "")
  assert.equal(firstName("   "), "")
  assert.equal(firstName(null), "")
  assert.equal(firstName(undefined), "")
  assert.equal(greetingLine("09:00", ""), "Buenos días")
  assert.equal(greetingLine("09:00", null), "Buenos días")
})
