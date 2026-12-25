import type { PatientStatus } from "@/lib/patient-rules"

const CHIP: Record<PatientStatus, { label: string; className: string }> = {
  active: { label: "Activo", className: "bg-success-container text-success" },
  first_visit_pending: { label: "Primera consulta", className: "bg-warning-container text-warning" },
  inactive: { label: "Inactivo", className: "bg-surface-container text-secondary" },
}

/** Estado del paciente: Activo, Primera consulta o Inactivo (reglas en patient-rules.ts). */
export default function StatusChip({ status }: { status: PatientStatus }) {
  const chip = CHIP[status]
  return (
    <span className={`inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${chip.className}`}>
      {chip.label}
    </span>
  )
}
