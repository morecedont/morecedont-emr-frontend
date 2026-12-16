import { prisma } from "@/lib/prisma"
import { patientStatusWhere } from "@/lib/patient-rules"
import { venezuelaMonthStart } from "@/lib/venezuela-time"

interface BottomStatsCardsProps {
  doctorId: string
}

// Números reales de los pacientes que atiende el doctor (current_doctor_id), sin
// filtros del listado. Antes había tarjetas con datos fijos ("499 espacios",
// "respaldo en 45 minutos") que un doctor podía creerse.
async function getStats(doctorId: string) {
  // Meses en la hora de Venezuela: el servidor (Vercel) corre en UTC.
  const now = new Date()
  const startOfThisMonth = venezuelaMonthStart(now)
  const startOfLastMonth = venezuelaMonthStart(now, -1)
  const mine = { current_doctor_id: doctorId }

  const [thisMonth, lastMonth, active, pending] = await Promise.all([
    prisma.patients.count({ where: { ...mine, created_at: { gte: startOfThisMonth } } }),
    prisma.patients.count({
      where: { ...mine, created_at: { gte: startOfLastMonth, lt: startOfThisMonth } },
    }),
    // Activo e inactivo con las mismas reglas que la lista (src/lib/patient-rules.ts).
    prisma.patients.count({ where: { ...mine, ...patientStatusWhere("active", now) } }),
    prisma.patients.count({ where: { ...mine, ...patientStatusWhere("first_visit_pending", now) } }),
  ])
  return { thisMonth, lastMonth, active, pending }
}

function StatCard({
  icon,
  title,
  value,
  detail,
}: {
  icon: string
  title: string
  value: number
  detail: string
}) {
  return (
    <div className="bg-surface-container-lowest p-6 rounded-xl shadow-sm border border-outline-variant/10">
      <div className="flex items-center gap-3 mb-4">
        <div className="w-10 h-10 rounded-full bg-surface-container-low flex items-center justify-center shrink-0">
          <span className="material-symbols-outlined text-sidebar-active">{icon}</span>
        </div>
        <h3 className="font-bold text-on-surface">{title}</h3>
      </div>
      <p className="text-3xl font-extrabold text-sidebar-active">{value}</p>
      <p className="text-xs text-secondary mt-1">{detail}</p>
    </div>
  )
}

export default async function BottomStatsCards({ doctorId }: BottomStatsCardsProps) {
  const { thisMonth, lastMonth, active, pending } = await getStats(doctorId)

  return (
    <div className="mt-6 sm:mt-8 grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-6">
      <StatCard
        icon="person_add"
        title="Nuevos este mes"
        value={thisMonth}
        detail={lastMonth === 1 ? "1 el mes pasado" : `${lastMonth} el mes pasado`}
      />
      <StatCard
        icon="how_to_reg"
        title="Pacientes activos"
        value={active}
        detail="Con una visita en los últimos 6 meses"
      />
      <StatCard
        icon="schedule"
        title="Primera visita pendiente"
        value={pending}
        detail="Registrados con una cita, falta la ficha"
      />
    </div>
  )
}
