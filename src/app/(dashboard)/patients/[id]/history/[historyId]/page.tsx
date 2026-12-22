import { notFound, redirect } from "next/navigation"
import Link from "next/link"
import { requireActiveProfile } from "@/lib/session"
import { auditRead } from "@/lib/audit"
import { prisma } from "@/lib/prisma"
import HistoryHeader, { type HistoryHeaderData } from "./components/HistoryHeader"
import HistoryTabs, { type HistoryTabsData } from "./components/HistoryTabs"
import DraftBanner from "./components/DraftBanner"
import { canEditHistories, canReadHistory, canSeeAmount, isOwner, resolvePatientRole } from "@/lib/patient-access"
import type { ToothRecord } from "@/components/shared/Odontogram"
import type { EndoRecord } from "./components/tabs/EndodonticsTab"

function calcAge(dob: Date | null | undefined): number | null {
  if (!dob) return null
  const today = new Date()
  let age = today.getFullYear() - dob.getFullYear()
  const m = today.getMonth() - dob.getMonth()
  if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--
  return age
}

export default async function HistoryDetailPage({
  params,
}: {
  params: Promise<{ id: string; historyId: string }>
}) {
  const { id, historyId } = await params
  const profile = await requireActiveProfile()
  if (!profile) redirect("/login")

  const history = await prisma.medical_histories.findUnique({
    relationLoadStrategy: "join",
    where: { id: historyId },
    include: {
      patients: { select: { id: true, full_name: true, date_of_birth: true, id_number: true, blood_type: true, current_doctor_id: true, patient_access: { where: { doctor_id: profile.id }, select: { level: true } } } },
      clinics: true,
      profiles: true,
      medical_backgrounds: true,
      dental_exams: {
        include: { tooth_records: true },
      },
      endodontics: {
        include: {
          endodontic_sessions: { orderBy: { session_date: "asc" } },
          endodontic_canals: { orderBy: { created_at: "asc" } },
        },
        orderBy: { created_at: "asc" },
      },
      treatment_items: {
        orderBy: { item_number: "asc" },
        include: { author: { select: { full_name: true } } },
      },
      // Pagos: solo los que registró este doctor (sus montos no se comparten).
      treatment_payments: { where: { created_by: profile.id }, orderBy: { payment_date: "asc" } },
    },
  })

  if (!history) notFound()
  if (history.patient_id !== id) notFound()
  const isCreator = history.doctor_id === profile.id
  const role = resolvePatientRole(history.patients.current_doctor_id, history.patients.patient_access[0]?.level, profile.id)
  if (!canReadHistory(role, isCreator)) notFound()
  await auditRead({ action: "history.viewed", actorId: profile.id, patientId: id, historyId })
  const isCurrentDoctor = isOwner(role)
  // Editan el doctor actual y quien tiene acceso "edit"; el creador sin acceso y
  // quien tiene acceso "view" la leen.
  const canEdit = canEditHistories(role)

  const patient = history.patients
  const derivedStatus: "draft" | "active" | "completed" = (() => {
    if (history.status === "draft") return "draft"
    const sixMonthsAgo = new Date()
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6)
    return history.created_at >= sixMonthsAgo ? "active" : "completed"
  })()

  // Header data
  const headerData: HistoryHeaderData = {
    historyId: history.id,
    patientId: id,
    patientName: patient.full_name,
    patientAge: calcAge(patient.date_of_birth),
    bloodType: patient.blood_type ?? null,
    idNumber: patient.id_number ?? null,
    clinicName: history.clinics?.name ?? null,
    createdAt: history.created_at.toISOString(),
    updatedAt: history.updated_at.toISOString(),
    doctorName: history.profiles.full_name,
    status: derivedStatus,
    canEdit,
  }

  // Medical background
  const bg = history.medical_backgrounds
    ? {
        cardio_heart_problems: history.medical_backgrounds.cardio_heart_problems ?? false,
        cardio_rheumatic_fever: history.medical_backgrounds.cardio_rheumatic_fever ?? false,
        cardio_antibiotics_before: history.medical_backgrounds.cardio_antibiotics_before ?? false,
        cardio_mitral_valve_prolapse: history.medical_backgrounds.cardio_mitral_valve_prolapse ?? false,
        cardio_easy_fatigue: history.medical_backgrounds.cardio_easy_fatigue ?? false,
        cardio_high_blood_pressure: history.medical_backgrounds.cardio_high_blood_pressure ?? false,
        resp_frequent_flu: history.medical_backgrounds.resp_frequent_flu ?? false,
        resp_tuberculosis: history.medical_backgrounds.resp_tuberculosis ?? false,
        resp_asthma_sinusitis: history.medical_backgrounds.resp_asthma_sinusitis ?? false,
        resp_chronic_cough_blood: history.medical_backgrounds.resp_chronic_cough_blood ?? false,
        endo_diabetes: history.medical_backgrounds.endo_diabetes ?? false,
        endo_thyroid_problems: history.medical_backgrounds.endo_thyroid_problems ?? false,
        endo_thirst_frequent_urination: history.medical_backgrounds.endo_thirst_frequent_urination ?? false,
        endo_other_glandular: history.medical_backgrounds.endo_other_glandular ?? false,
        neuro_psychiatric_treatment: history.medical_backgrounds.neuro_psychiatric_treatment ?? false,
        neuro_thyroid_problems: history.medical_backgrounds.neuro_thyroid_problems ?? false,
        neuro_frequent_depression: history.medical_backgrounds.neuro_frequent_depression ?? false,
        gastro_liver_problems: history.medical_backgrounds.gastro_liver_problems ?? false,
        gastro_reflux_vomiting: history.medical_backgrounds.gastro_reflux_vomiting ?? false,
        gastro_ulcers: history.medical_backgrounds.gastro_ulcers ?? false,
        gastro_frequent_diarrhea: history.medical_backgrounds.gastro_frequent_diarrhea ?? false,
        gastro_unexplained_weight_loss: history.medical_backgrounds.gastro_unexplained_weight_loss ?? false,
        renal_kidney_problems: history.medical_backgrounds.renal_kidney_problems ?? false,
        renal_sti: history.medical_backgrounds.renal_sti ?? false,
        immun_drug_allergy: history.medical_backgrounds.immun_drug_allergy ?? false,
        immun_autoimmune_disease: history.medical_backgrounds.immun_autoimmune_disease ?? false,
        immun_immunosuppressants: history.medical_backgrounds.immun_immunosuppressants ?? false,
        blood_anemia: history.medical_backgrounds.blood_anemia ?? false,
        blood_leukemia: history.medical_backgrounds.blood_leukemia ?? false,
        blood_easy_bleeding: history.medical_backgrounds.blood_easy_bleeding ?? false,
        female_contraceptives: history.medical_backgrounds.female_contraceptives ?? false,
        female_osteoporosis: history.medical_backgrounds.female_osteoporosis ?? false,
        female_pregnant: history.medical_backgrounds.female_pregnant ?? false,
        female_breastfeeding: history.medical_backgrounds.female_breastfeeding ?? false,
        family_hypertension: history.medical_backgrounds.family_hypertension ?? false,
        family_diabetes: history.medical_backgrounds.family_diabetes ?? false,
        family_cardiovascular: history.medical_backgrounds.family_cardiovascular ?? false,
        family_cancer: history.medical_backgrounds.family_cancer ?? false,
        family_renal: history.medical_backgrounds.family_renal ?? false,
        family_mental_health: history.medical_backgrounds.family_mental_health ?? false,
        family_other: history.medical_backgrounds.family_other ?? null,
        clinical_observations: history.medical_backgrounds.clinical_observations ?? null,
        allergy_notes: history.medical_backgrounds.allergy_notes ?? null,
      }
    : null

  // Dental exam
  const exam = history.dental_exams
    ? {
        problem_atm: history.dental_exams.problem_atm ?? false,
        problem_crowding: history.dental_exams.problem_crowding ?? false,
        problem_periodontitis: history.dental_exams.problem_periodontitis ?? false,
        problem_gingivitis: history.dental_exams.problem_gingivitis ?? false,
        problem_habits: history.dental_exams.problem_habits ?? false,
        problem_takes_aspirin: history.dental_exams.problem_takes_aspirin ?? false,
        problem_wisdom_extract: history.dental_exams.problem_wisdom_extract ?? false,
        problem_other: history.dental_exams.problem_other ?? null,
        eruption_status: (history.dental_exams.eruption_status ?? null) as "erupted" | "semi" | "not_erupted" | null,
        specifications: history.dental_exams.specifications ?? null,
        observations: history.dental_exams.observations ?? null,
        definitive_diagnosis: history.dental_exams.definitive_diagnosis ?? null,
        treatment_plan_notes: history.dental_exams.treatment_plan_notes ?? null,
      }
    : null

  const toothRecords: ToothRecord[] = (history.dental_exams?.tooth_records ?? []).map((tr) => ({
    toothNumber: tr.tooth_number,
    vestibularStatus: tr.vestibular_status ?? "healthy",
    lingualStatus: tr.lingual_status ?? "healthy",
  }))

  // Endodontics
  const endoRecords: EndoRecord[] = history.endodontics.map((e) => ({
    id: e.id,
    tooth_number: e.tooth_number,
    pain_type: e.pain_type ?? null,
    pain_intensity: e.pain_intensity ?? null,
    pain_quality: e.pain_quality ?? null,
    pain_relief: e.pain_relief as string[],
    percussion_vertical: e.percussion_vertical ?? null,
    percussion_horizontal: e.percussion_horizontal ?? null,
    palpation_apical: e.palpation_apical ?? null,
    palpation_gum: e.palpation_gum ?? null,
    mobility_grade: e.mobility_grade ?? null,
    thermal_tests: e.thermal_tests ?? null,
    pulp_chamber: e.pulp_chamber ?? null,
    canals: e.canals ?? null,
    periapical_zone: e.periapical_zone ?? null,
    pulp_diagnosis: e.pulp_diagnosis ?? null,
    periapical_diagnosis: e.periapical_diagnosis ?? null,
    canal_name: e.canal_name ?? null,
    canal_reference: e.canal_reference ?? null,
    canal_length: e.canal_length ?? null,
    irrigation_protocols: e.irrigation_protocols,
    instrumentation: e.instrumentation as string[],
    obturation: e.obturation ?? null,
    sealer_cement: e.sealer_cement ?? null,
    file_initial: e.file_initial ?? null,
    file_final: e.file_final ?? null,
    file_length: e.file_length ? e.file_length.toString() : null,
    file_notes: e.file_notes ?? null,
    endodontic_sessions: e.endodontic_sessions.map((s) => ({
      id: s.id,
      session_date: s.session_date ? s.session_date.toISOString() : null,
      activities: s.activities as string[],
      notes: s.notes ?? null,
    })),
    endodontic_canals: e.endodontic_canals.map((c) => ({
      id: c.id,
      canal_code: c.canal_code,
      canal_label: c.canal_label,
      reference: c.reference ?? null,
      length_mm: c.length_mm ? c.length_mm.toString() : null,
      notes: c.notes ?? null,
    })),
  }))

  const tabsData: HistoryTabsData = {
    historyId: history.id,
    patientId: id,
    // Carpeta del storage donde sube el doctor de la sesión (no el creador de la historia)
    doctorId: profile.id,
    currency: history.currency,
    canEdit,
    // Borrar archivos queda para el doctor actual.
    canDeleteFiles: isCurrentDoctor,
    bg,
    exam,
    toothRecords,
    endoRecords,
    items: history.treatment_items.map((i) => ({
      id: i.id,
      item_number: i.item_number,
      description: i.description,
      // El costo lo ve solo quien escribió el tratamiento: a los demás no se les
      // manda el monto, solo quién lo escribió (ver canSeeAmount).
      cost: canSeeAmount(i.created_by, profile.id) ? i.cost.toString() : null,
      authorName: canSeeAmount(i.created_by, profile.id) ? null : i.author.full_name,
    })),
    payments: history.treatment_payments.map((p) => ({
      id: p.id,
      payment_date: p.payment_date.toISOString(),
      tooth_unit: p.tooth_unit ?? null,
      clinical_activity: p.clinical_activity,
      cost: p.cost.toString(),
      payment: p.payment.toString(),
      balance: p.balance ? p.balance.toString() : null,
    })),
  }

  return (
    <div className="min-h-screen bg-surface-container-low">
      {/* Breadcrumb */}
      <div className="px-4 sm:px-6 lg:px-8 pt-4 pb-2">
        <nav className="flex items-center gap-1.5 text-xs font-medium text-secondary max-w-7xl mx-auto">
          <Link href="/patients" className="hover:text-sidebar-active transition-colors">
            Pacientes
          </Link>
          <span className="material-symbols-outlined text-[14px]">chevron_right</span>
          <Link href={`/patients/${id}`} className="hover:text-sidebar-active transition-colors">
            {patient.full_name}
          </Link>
          <span className="material-symbols-outlined text-[14px]">chevron_right</span>
          <span className="text-on-surface font-semibold">
            Historia {new Date(history.created_at).toLocaleDateString("es-ES", { month: "short", year: "numeric" })}
          </span>
        </nav>
      </div>

      <HistoryHeader data={headerData} />
      {derivedStatus === "draft" && isCurrentDoctor && (
        <DraftBanner historyId={historyId} patientId={id} />
      )}
      {(role === null || role === "view") && (
        <div className="px-4 sm:px-6 lg:px-8 pt-4">
          <p className="max-w-7xl mx-auto rounded-xl bg-surface-container px-4 py-3 text-sm text-on-surface-variant">
            {role === null
              ? "Este paciente ahora lo atiende otro doctor. Puedes leer esta historia, pero no editarla."
              : "Tienes acceso para ver esta historia, pero no para editarla."}
          </p>
        </div>
      )}
      <HistoryTabs data={tabsData} />
    </div>
  )
}
