import Link from "next/link"
import { getDashboardMetrics } from "@/lib/data/dashboard"
import { VENEZUELA_TIME_ZONE } from "@/lib/venezuela-time"
import { initials } from "@/lib/initials"
import { avatarClass } from "./RecentPatientsTable"

// "10 dic", con el día de Venezuela (el servidor corre en UTC).
const DAY_FORMAT = new Intl.DateTimeFormat("es", { day: "numeric", month: "short", timeZone: VENEZUELA_TIME_ZONE })

export default async function FrequentPatientsServer({ doctorId }: { doctorId: string }) {
  const { topPatients } = await getDashboardMetrics(doctorId)

  return (
    <section aria-labelledby="mas-frecuentes" className="flex flex-col gap-3.5 rounded-[20px] bg-surface-container-lowest px-6 pb-6 pt-5">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 id="mas-frecuentes" className="font-display text-lg font-bold tracking-tight text-navy">Más frecuentes</h2>
          <p className="mt-0.5 text-[13px] text-muted">Los pacientes que más te visitan</p>
        </div>
        <Link href="/patients" className="inline-flex h-11 shrink-0 items-center text-sm font-semibold text-brand transition-colors hover:text-brand-deep">
          Ver pacientes
        </Link>
      </div>

      {topPatients.length === 0 ? (
        <div className="py-4 text-center">
          <p className="font-bold text-navy">Sin visitas aún</p>
          <p className="mt-1 text-sm text-muted">Aquí verás tus pacientes más frecuentes.</p>
        </div>
      ) : (
        <ul className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {topPatients.map((p) => {
            const lastVisit = DAY_FORMAT.format(new Date(p.last_visit))
            return (
              <li key={p.patient_id}>
                <Link
                  href={`/patients/${p.patient_id}`}
                  className="group flex min-h-19 items-center gap-3 rounded-[18px] bg-brand-wash px-3.5 py-3 text-navy transition-all hover:-translate-y-0.5 hover:bg-brand-tint hover:shadow-lg hover:shadow-brand-deep/20 motion-reduce:transform-none"
                >
                  <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] text-sm font-bold ${avatarClass(p.full_name)}`} aria-hidden="true">
                    {initials(p.full_name)}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <b className="line-clamp-2 text-sm font-semibold leading-snug transition-colors group-hover:text-brand-deep">{p.full_name}</b>
                    <small className="truncate text-xs text-muted">{p.procedure ? `${lastVisit} · ${p.procedure}` : lastVisit}</small>
                  </span>
                  <span className="flex shrink-0 flex-col items-end">
                    <b className="font-display text-lg font-extrabold leading-none">{p.visit_count}</b>
                    <small className="text-xs text-muted">{p.visit_count === 1 ? "visita" : "visitas"}</small>
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
