"use server"

import { requireActiveProfile } from "@/lib/session"
import { prisma } from "@/lib/prisma"
import { canReadHistory, getHistoryAccess } from "@/lib/patient-access"
import { venezuelaDate } from "@/lib/venezuela-time"

// Datos del presupuesto en PDF (plan de tratamiento de una historia). El PDF se
// arma en el navegador (lib/pdf/budget-pdf.ts); aquí solo se revisa el acceso y se
// devuelven datos planos (los Decimal como texto).
//
// Cada monto lo ve solo quien lo escribió (decidido 2026-12-21, ver canSeeAmount):
// el presupuesto lleva solo los tratamientos de quien lo descarga, y lo puede
// descargar cualquiera que pueda leer la historia y tenga tratamientos propios en
// ella (el dueño, quien tiene acceso "edit", o el doctor anterior después de un
// traspaso, con lo que él escribió).

export interface BudgetData {
  /** Día de emisión en Venezuela, "yyyy-MM-dd". */
  issuedOn: string
  currency: string
  doctor: {
    fullName: string
    licenseNumber: string | null
    specialty: string | null
    phone: string | null
    email: string
  }
  clinic: { name: string; address: string | null; phone: string | null } | null
  patient: { fullName: string; idNumber: string | null }
  items: { item_number: number; description: string; cost: string }[]
}

export async function getBudget(
  historyId: string
): Promise<{ error: string } | { budget: BudgetData }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }
  if (typeof historyId !== "string" || historyId === "") return { error: "No autorizado" }

  try {
    const access = await getHistoryAccess(historyId, profile.id)
    if (!access || !canReadHistory(access.role, access.isCreator)) return { error: "No autorizado" }

    const history = await prisma.medical_histories.findUnique({
      where: { id: historyId },
      select: {
        currency: true,
        clinics: { select: { name: true, address: true, phone: true } },
        patients: { select: { full_name: true, id_number: true } },
        treatment_items: {
          where: { created_by: profile.id },
          select: { item_number: true, description: true, cost: true },
          orderBy: { item_number: "asc" },
        },
      },
    })
    if (!history) return { error: "No autorizado" }
    if (history.treatment_items.length === 0) {
      return { error: "No tienes tratamientos en este plan para el presupuesto." }
    }

    return {
      budget: {
        issuedOn: venezuelaDate(),
        currency: history.currency,
        doctor: {
          fullName: profile.full_name,
          licenseNumber: profile.license_number,
          specialty: profile.specialty,
          phone: profile.phone,
          email: profile.email,
        },
        clinic: history.clinics,
        patient: { fullName: history.patients.full_name, idNumber: history.patients.id_number },
        items: history.treatment_items.map((i) => ({
          item_number: i.item_number,
          description: i.description,
          cost: i.cost.toString(),
        })),
      },
    }
  } catch (err) {
    console.error("getBudget:", err)
    return { error: "No pudimos preparar el presupuesto. Intenta de nuevo." }
  }
}
