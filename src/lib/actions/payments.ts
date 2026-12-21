"use server"

import { requireActiveProfile } from "@/lib/session"
import { prisma } from "@/lib/prisma"
import { Prisma } from "@prisma/client"
import { editableHistoryWhere } from "@/lib/patient-access"
import { parseInput } from "@/lib/schemas/common"
import { HISTORY_LABELS, singlePaymentSchema } from "@/lib/schemas/history"

export async function addPayment(
  medicalHistoryId: string,
  input: {
    date: string
    toothUnit: string
    clinicalActivity: string
    cost: number
    payment: number
  }
): Promise<{ error?: string }> {
  const profile = await requireActiveProfile()
  if (!profile) return { error: "No autorizado" }

  // Registra pagos quien edita la historia (doctor actual o acceso "edit"), no quien
  // la creó: después de un traspaso el doctor anterior ya no registra pagos. El pago
  // queda a su nombre y sus montos los ve solo él (ver canSeeAmount).
  const history = await prisma.medical_histories.findFirst({
    where: editableHistoryWhere(medicalHistoryId, profile.id),
    select: { id: true },
  })
  if (!history) return { error: "No autorizado" }

  // Una action se puede llamar con un POST armado a mano: se valida todo antes de guardar.
  const parsed = parseInput(singlePaymentSchema, input, HISTORY_LABELS)
  if ("error" in parsed) return { error: parsed.error }
  const data = parsed.data

  try {
    await prisma.treatment_payments.create({
      data: {
        medical_history_id: medicalHistoryId,
        created_by: profile.id,
        payment_date: new Date(data.date),
        tooth_unit: data.toothUnit || null,
        clinical_activity: data.clinicalActivity,
        cost: new Prisma.Decimal(data.cost || 0),
        payment: new Prisma.Decimal(data.payment || 0),
      },
    })
    return {}
  } catch (err) {
    console.error("addPayment error:", err)
    return { error: "Error al registrar el pago" }
  }
}
