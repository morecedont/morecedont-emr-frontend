import FormSkeleton from "@/components/shared/FormSkeleton"

export default function NewPatientLoading() {
  return <FormSkeleton steps={6} label="Cargando el alta de paciente…" />
}
