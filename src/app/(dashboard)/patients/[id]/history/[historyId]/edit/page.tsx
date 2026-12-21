import { notFound, redirect } from "next/navigation"
import { requireActiveProfile } from "@/lib/session"
import { prisma } from "@/lib/prisma"
import EditHistoryWizard from "./EditHistoryWizard"
import { canEditHistories, canReadHistory, canSeePrices, resolvePatientRole } from "@/lib/patient-access"
import type { MedicalBackgroundData } from "@/lib/actions/patients"
import type { ExamFormData } from "@/app/(dashboard)/patients/new/steps/Step4DentalExam"
import type { InitialEndoData } from "@/app/(dashboard)/patients/new/steps/Step5Endodontics"

export default async function EditHistoryPage({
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
      patients: { select: { current_doctor_id: true, patient_access: { where: { doctor_id: profile.id }, select: { level: true } } } },
      medical_backgrounds: true,
      dental_exams: {
        include: { tooth_records: true },
      },
      endodontics: {
        include: {
          endodontic_sessions: true,
          endodontic_canals: { orderBy: { created_at: "asc" } },
        },
        orderBy: { created_at: "asc" },
      },
      treatment_items: { orderBy: { item_number: "asc" } },
      treatment_payments: { orderBy: { payment_date: "asc" } },
    },
  })

  if (!history) notFound()
  if (history.patient_id !== id) notFound()
  const isCreator = history.doctor_id === profile.id
  const role = resolvePatientRole(history.patients.current_doctor_id, history.patients.patient_access[0]?.level, profile.id)
  if (!canReadHistory(role, isCreator)) notFound()
  // Editan el doctor actual y quien tiene acceso "edit". El que la creó antes de un
  // traspaso, o quien solo puede verla, vuelve a la vista de lectura.
  if (!canEditHistories(role)) redirect(`/patients/${id}/history/${historyId}`)
  // El plan con sus costos y los pagos son del doctor actual: con acceso "edit" el
  // editor no tiene ese paso y no se le manda ningún monto (ver canSeePrices).
  const showPrices = canSeePrices(role)

  const bg = history.medical_backgrounds
  const medicalBackground: MedicalBackgroundData | null = bg
    ? {
        cardio_heart_problems: bg.cardio_heart_problems ?? false,
        cardio_rheumatic_fever: bg.cardio_rheumatic_fever ?? false,
        cardio_antibiotics_before: bg.cardio_antibiotics_before ?? false,
        cardio_mitral_valve_prolapse: bg.cardio_mitral_valve_prolapse ?? false,
        cardio_easy_fatigue: bg.cardio_easy_fatigue ?? false,
        cardio_high_blood_pressure: bg.cardio_high_blood_pressure ?? false,
        resp_frequent_flu: bg.resp_frequent_flu ?? false,
        resp_tuberculosis: bg.resp_tuberculosis ?? false,
        resp_asthma_sinusitis: bg.resp_asthma_sinusitis ?? false,
        resp_chronic_cough_blood: bg.resp_chronic_cough_blood ?? false,
        endo_diabetes: bg.endo_diabetes ?? false,
        endo_thyroid_problems: bg.endo_thyroid_problems ?? false,
        endo_thirst_frequent_urination: bg.endo_thirst_frequent_urination ?? false,
        endo_other_glandular: bg.endo_other_glandular ?? false,
        neuro_psychiatric_treatment: bg.neuro_psychiatric_treatment ?? false,
        neuro_thyroid_problems: bg.neuro_thyroid_problems ?? false,
        neuro_frequent_depression: bg.neuro_frequent_depression ?? false,
        gastro_liver_problems: bg.gastro_liver_problems ?? false,
        gastro_reflux_vomiting: bg.gastro_reflux_vomiting ?? false,
        gastro_ulcers: bg.gastro_ulcers ?? false,
        gastro_frequent_diarrhea: bg.gastro_frequent_diarrhea ?? false,
        gastro_unexplained_weight_loss: bg.gastro_unexplained_weight_loss ?? false,
        renal_kidney_problems: bg.renal_kidney_problems ?? false,
        renal_sti: bg.renal_sti ?? false,
        immun_drug_allergy: bg.immun_drug_allergy ?? false,
        immun_autoimmune_disease: bg.immun_autoimmune_disease ?? false,
        immun_immunosuppressants: bg.immun_immunosuppressants ?? false,
        blood_anemia: bg.blood_anemia ?? false,
        blood_leukemia: bg.blood_leukemia ?? false,
        blood_easy_bleeding: bg.blood_easy_bleeding ?? false,
        female_contraceptives: bg.female_contraceptives ?? false,
        female_osteoporosis: bg.female_osteoporosis ?? false,
        female_pregnant: bg.female_pregnant ?? false,
        female_breastfeeding: bg.female_breastfeeding ?? false,
        family_hypertension: bg.family_hypertension ?? false,
        family_diabetes: bg.family_diabetes ?? false,
        family_cardiovascular: bg.family_cardiovascular ?? false,
        family_cancer: bg.family_cancer ?? false,
        family_renal: bg.family_renal ?? false,
        family_mental_health: bg.family_mental_health ?? false,
        family_other: bg.family_other ?? "",
        clinical_observations: bg.clinical_observations ?? "",
        allergy_notes: bg.allergy_notes ?? "",
      }
    : null

  const exam = history.dental_exams
  const dentalExam: ExamFormData | null = exam
    ? {
        problem_atm: exam.problem_atm ?? false,
        problem_crowding: exam.problem_crowding ?? false,
        problem_periodontitis: exam.problem_periodontitis ?? false,
        problem_gingivitis: exam.problem_gingivitis ?? false,
        problem_habits: exam.problem_habits ?? false,
        problem_takes_aspirin: exam.problem_takes_aspirin ?? false,
        problem_wisdom_extract: exam.problem_wisdom_extract ?? false,
        problem_other: exam.problem_other ?? "",
        eruption_status: (exam.eruption_status ?? "") as "erupted" | "semi" | "not_erupted" | "",
        specifications: exam.specifications ?? "",
        observations: exam.observations ?? "",
        definitive_diagnosis: exam.definitive_diagnosis ?? "",
        treatment_plan_notes: exam.treatment_plan_notes ?? "",
      }
    : null

  const toothRecords = (exam?.tooth_records ?? []).map((tr) => ({
    toothNumber: tr.tooth_number,
    vestibularStatus: tr.vestibular_status ?? "healthy",
    lingualStatus: tr.lingual_status ?? "healthy",
  }))

  const firstEndo = history.endodontics[0] ?? null
  const firstEndoRecord: InitialEndoData | null = firstEndo
    ? {
        toothNumber: firstEndo.tooth_number,
        painType: firstEndo.pain_type,
        painIntensity: firstEndo.pain_intensity,
        painQuality: firstEndo.pain_quality,
        painRelief: firstEndo.pain_relief as string[],
        percussionVertical: firstEndo.percussion_vertical,
        percussionHorizontal: firstEndo.percussion_horizontal,
        palpationApical: firstEndo.palpation_apical,
        palpationGum: firstEndo.palpation_gum,
        mobilityGrade: firstEndo.mobility_grade,
        thermalTests: firstEndo.thermal_tests,
        pulpChamber: firstEndo.pulp_chamber,
        canals: firstEndo.canals,
        periapicalZone: firstEndo.periapical_zone,
        pulpDiagnosis: firstEndo.pulp_diagnosis,
        periapicalDiagnosis: firstEndo.periapical_diagnosis,
        canalName: firstEndo.canal_name,
        canalReference: firstEndo.canal_reference,
        canalLength: firstEndo.canal_length,
        irrigationProtocols: firstEndo.irrigation_protocols,
        instrumentation: firstEndo.instrumentation as string[],
        obturation: firstEndo.obturation,
        sealerCement: firstEndo.sealer_cement ?? null,
        file_initial: firstEndo.file_initial ?? null,
        file_final: firstEndo.file_final ?? null,
        file_length: firstEndo.file_length ? parseFloat(firstEndo.file_length.toString()) : null,
        file_notes: firstEndo.file_notes ?? null,
        sessions: firstEndo.endodontic_sessions.map((s) => ({
          date: s.session_date ? s.session_date.toISOString().substring(0, 10) : "",
          activities: s.activities as string[],
          notes: s.notes ?? "",
        })),
        endodontic_canals: firstEndo.endodontic_canals.map((c) => ({
          id: c.id,
          canal_code: c.canal_code,
          canal_label: c.canal_label,
          reference: c.reference ?? "",
          length_mm: c.length_mm ? parseFloat(c.length_mm.toString()) : null,
          notes: c.notes ?? "",
        })),
      }
    : null

  const treatmentItems = (showPrices ? history.treatment_items : []).map((i) => ({
    description: i.description,
    cost: i.cost.toString(),
  }))

  const treatmentPayments = (showPrices ? history.treatment_payments : []).map((p) => ({
    date: p.payment_date.toISOString().substring(0, 10),
    toothUnit: p.tooth_unit ?? "",
    clinicalActivity: p.clinical_activity,
    cost: p.cost.toString(),
    payment: p.payment.toString(),
  }))

  return (
    <div className="min-h-screen bg-surface-container-low">
      <EditHistoryWizard
        historyId={historyId}
        patientId={id}
        currency={history.currency}
        medicalBackground={medicalBackground}
        dentalExam={dentalExam}
        toothRecords={toothRecords}
        firstEndoRecord={firstEndoRecord}
        treatmentItems={treatmentItems}
        treatmentPayments={treatmentPayments}
        showPlanStep={showPrices}
      />
    </div>
  )
}
