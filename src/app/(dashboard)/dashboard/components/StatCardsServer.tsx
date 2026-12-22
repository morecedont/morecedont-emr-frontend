import Link from "next/link"
import SegmentedBar, { type BarSegment } from "@/components/shared/SegmentedBar"
import { getDashboardMetrics } from "@/lib/data/dashboard"
import { getTodayAppointments, type TodayAppointment } from "@/lib/data/today"
import { time12 } from "@/lib/inicio-rules"
import { venezuelaTime } from "@/lib/venezuela-time"

type LegendItem = { text: string; swatchClassName: string }

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

function Legend({ items, className }: { items: LegendItem[]; className: string }) {
  return (
    <ul className={`flex flex-wrap gap-x-3 gap-y-1 text-xs ${className}`}>
      {items.map((item) => (
        <li key={item.text} className="flex items-center gap-1.5">
          <span className={`h-2 w-2 shrink-0 rounded-xs ${item.swatchClassName}`} aria-hidden="true" />
          {item.text}
        </li>
      ))}
    </ul>
  )
}

interface StatCardProps {
  href: string
  label: string
  value: number
  /** Texto junto al número. */
  caption: React.ReactNode
  segments: BarSegment[]
  barLabel: string
  legend: LegendItem[]
  /** La primera es la tarjeta oscura. */
  dark?: boolean
}

function StatCard({ href, label, value, caption, segments, barLabel, legend, dark = false }: StatCardProps) {
  return (
    <Link
      href={href}
      className={`group relative flex min-h-49 flex-col gap-3 overflow-hidden rounded-[20px] p-5 transition-all hover:-translate-y-0.5 hover:shadow-xl motion-reduce:transform-none ${
        dark
          ? "bg-navy text-on-primary hover:bg-navy-hover hover:shadow-navy/40"
          : "bg-surface-container-lowest text-navy hover:shadow-secondary/20"
      }`}
    >
      <span className="flex items-center justify-between gap-2">
        <span className={`text-[13px] font-medium ${dark ? "text-navy-link" : "text-muted"}`}>{label}</span>
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-navy-raised text-sky-soft transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 motion-reduce:transform-none" aria-hidden="true">
          <span className="material-symbols-outlined text-[20px]">arrow_outward</span>
        </span>
      </span>

      <span className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <span className="font-display text-5xl font-extrabold leading-none tracking-tighter tabular-nums">
          {value.toLocaleString("es")}
        </span>
        <span className={`text-[13px] ${dark ? "text-navy-link" : "text-muted"}`}>{caption}</span>
      </span>

      {legend.length > 0 && (
        <span className="mt-auto flex flex-col gap-2">
          <SegmentedBar
            segments={segments}
            label={barLabel}
            separatorClassName={dark ? "fill-navy" : "fill-surface-container-lowest"}
          />
          <Legend items={legend} className={dark ? "text-navy-link" : "text-muted"} />
        </span>
      )}
    </Link>
  )
}

function todayBreakdown(today: TodayAppointment[]) {
  const count = (status: TodayAppointment["status"]) => today.filter((a) => a.status === status).length
  const confirmed = count("confirmed")
  const scheduled = count("scheduled")
  const completed = count("completed")
  const missed = count("no_show")

  const rows = [
    { n: confirmed, text: plural(confirmed, "confirmada", "confirmadas"), fill: "fill-dot-confirmed", swatch: "bg-dot-confirmed" },
    { n: scheduled, text: plural(scheduled, "agendada", "agendadas"), fill: "fill-dot-scheduled", swatch: "bg-dot-scheduled" },
    { n: completed, text: plural(completed, "completada", "completadas"), fill: "fill-dot-done", swatch: "bg-dot-done" },
    { n: missed, text: missed === 1 ? "1 no vino" : `${missed} no vinieron`, fill: "fill-dot-missed", swatch: "bg-dot-missed" },
  ].filter((r) => r.n > 0)

  return {
    segments: rows.map((r) => ({ value: r.n, fillClassName: r.fill })),
    legend: rows.map((r) => ({ text: r.text, swatchClassName: r.swatch })),
    barLabel: rows.map((r) => r.text).join(", "),
  }
}

export default async function StatCardsServer({ doctorId }: { doctorId: string }) {
  const [{ totalPatients, statusCounts, clinicMix }, today] = await Promise.all([
    getDashboardMetrics(doctorId),
    getTodayAppointments(doctorId),
  ])

  // Pacientes por estado.
  const statusRows = [
    { n: statusCounts.active, text: plural(statusCounts.active, "activo", "activos"), fill: "fill-brand-soft", swatch: "bg-brand-soft" },
    { n: statusCounts.firstVisit, text: `${statusCounts.firstVisit} por primera visita`, fill: "fill-dot-scheduled", swatch: "bg-dot-scheduled" },
    { n: statusCounts.inactive, text: plural(statusCounts.inactive, "inactivo", "inactivos"), fill: "fill-bar-inactive", swatch: "bg-bar-inactive" },
  ].filter((r) => r.n > 0)

  // Citas de hoy, sin canceladas.
  const day = todayBreakdown(today)
  const first = today[0]

  // Pacientes por clínica: las dos con más, el resto junto y los que no tienen clínica.
  const [mainClinic, secondClinic, ...restClinics] = clinicMix.clinics
  const others = restClinics.reduce((sum, c) => sum + c.patient_count, 0)
  const clinicRows = [
    mainClinic && { n: mainClinic.patient_count, text: `${mainClinic.name} ${mainClinic.patient_count}`, fill: "fill-brand", swatch: "bg-brand" },
    secondClinic && { n: secondClinic.patient_count, text: `${secondClinic.name} ${secondClinic.patient_count}`, fill: "fill-sky", swatch: "bg-sky" },
    others > 0 && { n: others, text: `Otras clínicas ${others}`, fill: "fill-navy-text", swatch: "bg-navy-text" },
    clinicMix.noClinic > 0 && { n: clinicMix.noClinic, text: `Sin clínica ${clinicMix.noClinic}`, fill: "fill-bar-soft", swatch: "bg-bar-soft" },
  ].filter((r): r is { n: number; text: string; fill: string; swatch: string } => Boolean(r))

  return (
    <section aria-label="Resumen" className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <StatCard
        dark
        href="/patients"
        label="Total de pacientes"
        value={totalPatients}
        caption="en tu cuenta"
        segments={statusRows.map((r) => ({ value: r.n, fillClassName: r.fill }))}
        barLabel={statusRows.map((r) => r.text).join(", ")}
        legend={statusRows.map((r) => ({ text: r.text, swatchClassName: r.swatch }))}
      />
      <StatCard
        href="/agenda"
        label="Citas de hoy"
        value={today.length}
        caption={first ? `la primera a las ${time12(venezuelaTime(new Date(first.start)))}` : "No tienes citas hoy"}
        segments={day.segments}
        barLabel={day.barLabel}
        legend={day.legend}
      />
      <StatCard
        /* Sin id (por ejemplo, un dato de la caché de antes de este cambio) va a la lista sin filtro. */
        href={mainClinic?.id ? `/patients?clinic=${encodeURIComponent(mainClinic.id)}` : "/patients"}
        label="Clínica principal"
        value={mainClinic?.patient_count ?? 0}
        caption={
          mainClinic ? (
            <>
              {mainClinic.patient_count === 1 ? "paciente en" : "pacientes en"}{" "}
              <b className="font-semibold text-navy">{mainClinic.name}</b>
            </>
          ) : (
            "Todavía no tienes clínicas"
          )
        }
        segments={clinicRows.map((r) => ({ value: r.n, fillClassName: r.fill }))}
        barLabel={clinicRows.map((r) => r.text).join(", ")}
        legend={clinicRows.map((r) => ({ text: r.text, swatchClassName: r.swatch }))}
      />
    </section>
  )
}
