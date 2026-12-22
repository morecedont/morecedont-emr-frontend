// Campos de los antecedentes médicos (medical_backgrounds) que puede mandar el
// formulario. Sin imports para probarlo solo (scripts/unit/medical-background.test.ts).
//
// saveMedicalBackground no pasa a Prisma lo que llega del navegador: arma el objeto
// con pickMedicalBackground. Así una clave de más (medical_history_id, id) no llega
// a la base y no puede mover los antecedentes a la historia de otro doctor.

export const BACKGROUND_BOOLEAN_FIELDS = [
  "cardio_heart_problems",
  "cardio_rheumatic_fever",
  "cardio_antibiotics_before",
  "cardio_mitral_valve_prolapse",
  "cardio_easy_fatigue",
  "cardio_high_blood_pressure",
  "resp_frequent_flu",
  "resp_tuberculosis",
  "resp_asthma_sinusitis",
  "resp_chronic_cough_blood",
  "endo_diabetes",
  "endo_thyroid_problems",
  "endo_thirst_frequent_urination",
  "endo_other_glandular",
  "neuro_psychiatric_treatment",
  "neuro_thyroid_problems",
  "neuro_frequent_depression",
  "gastro_liver_problems",
  "gastro_reflux_vomiting",
  "gastro_ulcers",
  "gastro_frequent_diarrhea",
  "gastro_unexplained_weight_loss",
  "renal_kidney_problems",
  "renal_sti",
  "immun_drug_allergy",
  "immun_autoimmune_disease",
  "immun_immunosuppressants",
  "blood_anemia",
  "blood_leukemia",
  "blood_easy_bleeding",
  "female_contraceptives",
  "female_osteoporosis",
  "female_pregnant",
  "female_breastfeeding",
  // Antecedentes familiares
  "family_hypertension",
  "family_diabetes",
  "family_cardiovascular",
  "family_cancer",
  "family_renal",
  "family_mental_health",
] as const

export const BACKGROUND_TEXT_FIELDS = ["family_other", "clinical_observations", "allergy_notes"] as const

export type MedicalBackgroundData = {
  [K in (typeof BACKGROUND_BOOLEAN_FIELDS)[number]]: boolean
} & {
  [K in (typeof BACKGROUND_TEXT_FIELDS)[number]]: string
}

/** Lo que se guarda: solo los campos conocidos, cada uno con su tipo. */
export type MedicalBackgroundRecord = {
  [K in (typeof BACKGROUND_BOOLEAN_FIELDS)[number]]: boolean
} & {
  [K in (typeof BACKGROUND_TEXT_FIELDS)[number]]: string | null
}

/**
 * Copia solo los campos de los antecedentes. Las casillas son true solo si llegó
 * true; los textos quedan si son texto (si no, null). Cualquier otra clave se descarta.
 */
export function pickMedicalBackground(input: unknown): MedicalBackgroundRecord {
  const source = (typeof input === "object" && input !== null ? input : {}) as Record<string, unknown>
  const record = {} as Record<string, boolean | string | null>
  for (const field of BACKGROUND_BOOLEAN_FIELDS) record[field] = source[field] === true
  for (const field of BACKGROUND_TEXT_FIELDS) {
    const value = source[field]
    record[field] = typeof value === "string" ? value : null
  }
  return record as MedicalBackgroundRecord
}
