import Link from "next/link"
import type { PatientStatus } from "@/lib/patient-rules"
import { initials } from "@/lib/initials"

export type RecentPatient = {
  id: string
  fullName: string
  idNumber: string | null
  /** "14 dic 2026", o null si no tiene visitas. */
  lastVisit: string | null
  procedure: string | null
  status: PatientStatus
}

// Colores de avatar: los de categoría, elegidos por el nombre para que cada paciente conserve el suyo.
const AVATAR_CLASSES = [
  "bg-cat-blue-surface text-cat-blue",
  "bg-cat-cyan-surface text-cat-cyan",
  "bg-cat-purple-surface text-cat-purple",
  "bg-cat-pink-surface text-cat-pink",
]

export function avatarClass(name: string): string {
  let hash = 0
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + hash * 31
  return AVATAR_CLASSES[Math.abs(hash) % AVATAR_CLASSES.length]
}

const STATUS_CHIP: Record<PatientStatus, { label: string; className: string }> = {
  active: { label: "Activo", className: "bg-ok-bg text-ok" },
  inactive: { label: "Inactivo", className: "bg-neutral-chip text-neutral-chip-text" },
  first_visit_pending: { label: "Primera consulta", className: "bg-wa-bg text-wa" },
}

function StatusChip({ status }: { status: PatientStatus }) {
  const chip = STATUS_CHIP[status]
  return <span className={`inline-block whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${chip.className}`}>{chip.label}</span>
}

function Avatar({ name }: { name: string }) {
  return (
    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] text-[13px] font-bold ${avatarClass(name)}`} aria-hidden="true">
      {initials(name)}
    </span>
  )
}

function LastVisit({ patient }: { patient: RecentPatient }) {
  return (
    <>
      <b className={`block text-sm ${patient.lastVisit ? "font-semibold text-navy" : "font-medium text-muted"}`}>
        {patient.lastVisit ?? "Sin visitas"}
      </b>
      <span className="block truncate text-[13px] text-muted">{patient.procedure ?? "Sin procedimiento"}</span>
    </>
  )
}

export default function RecentPatientsTable({ patients }: { patients: RecentPatient[] }) {
  return (
    <section aria-labelledby="pacientes-recientes" className="flex min-w-0 flex-[1.6_1_520px] flex-col rounded-[20px] bg-surface-container-lowest pb-1.5 pt-2">
      <div className="flex items-center justify-between gap-2 px-6 pb-3 pt-4">
        <h2 id="pacientes-recientes" className="font-display text-lg font-bold tracking-tight text-navy">Pacientes recientes</h2>
        <Link href="/patients" className="inline-flex h-11 items-center text-sm font-semibold text-brand transition-colors hover:text-brand-deep">
          Ver todos
        </Link>
      </div>

      {patients.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-12 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-wash text-brand" aria-hidden="true">
            <span className="material-symbols-outlined text-3xl">person_search</span>
          </span>
          <p className="font-bold text-navy">Todavía no tienes pacientes</p>
          <p className="max-w-sm text-sm text-muted">Registra tu primer paciente con su ficha completa, o agéndalo con una cita y completa la ficha cuando venga.</p>
          <Link href="/patients/new" className="inline-flex h-11 items-center gap-2 rounded-[14px] bg-brand px-4.5 text-sm font-semibold text-on-primary shadow-glow transition-colors hover:bg-brand-deep">
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">add</span>
            Nuevo paciente
          </Link>
        </div>
      ) : (
        <>
          {/* Desde tablet: tabla */}
          <div className="hidden px-3 md:block">
            <table className="w-full table-fixed border-separate border-spacing-0 text-left">
              <thead>
                <tr className="text-xs font-semibold uppercase tracking-wider text-muted">
                  <th scope="col" className="border-b border-hairline px-3.5 pb-2.5 pt-2 font-semibold">Paciente</th>
                  <th scope="col" className="w-2/5 border-b border-hairline px-3.5 pb-2.5 pt-2 font-semibold">Última visita</th>
                  <th scope="col" className="w-36 border-b border-hairline px-3.5 pb-2.5 pt-2 text-right font-semibold">Estado</th>
                </tr>
              </thead>
              <tbody>
                {patients.map((patient) => (
                  // Toda la fila abre la ficha: el enlace del nombre es el que se lee y se enfoca; los de
                  // las otras celdas solo agrandan el área del clic.
                  <tr key={patient.id} className="group">
                    <th scope="row" className="h-18 rounded-l-2xl border-b border-canvas p-0 text-left font-normal transition-colors group-last:border-b-0 group-hover:border-transparent group-hover:bg-brand-wash">
                      <Link href={`/patients/${patient.id}`} className="flex h-18 items-center gap-3 px-3.5">
                        <Avatar name={patient.fullName} />
                        <span className="min-w-0">
                          <span className="line-clamp-2 block text-sm font-semibold leading-snug text-navy transition-colors group-hover:text-brand">
                            {patient.fullName}
                          </span>
                          <small className="block truncate text-xs text-muted">{patient.idNumber ?? "Sin cédula"}</small>
                        </span>
                      </Link>
                    </th>
                    <td className="border-b border-canvas p-0 transition-colors group-last:border-b-0 group-hover:border-transparent group-hover:bg-brand-wash">
                      <Link href={`/patients/${patient.id}`} tabIndex={-1} aria-hidden="true" className="flex h-18 min-w-0 flex-col justify-center px-3.5">
                        <LastVisit patient={patient} />
                      </Link>
                    </td>
                    <td className="rounded-r-2xl border-b border-canvas p-0 text-right transition-colors group-last:border-b-0 group-hover:border-transparent group-hover:bg-brand-wash">
                      <Link href={`/patients/${patient.id}`} tabIndex={-1} aria-hidden="true" className="flex h-18 items-center justify-end px-3.5">
                        <StatusChip status={patient.status} />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Celular: tarjetas */}
          <ul className="flex flex-col gap-2 px-3 pb-2 md:hidden">
            {patients.map((patient) => (
              <li key={patient.id}>
                <Link href={`/patients/${patient.id}`} className="flex items-center gap-3 rounded-2xl p-3 transition-colors hover:bg-brand-wash">
                  <Avatar name={patient.fullName} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-navy">{patient.fullName}</span>
                    <span className="block truncate text-[13px] text-muted">
                      {patient.lastVisit ?? "Sin visitas"} · {patient.procedure ?? "Sin procedimiento"}
                    </span>
                  </span>
                  <StatusChip status={patient.status} />
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
