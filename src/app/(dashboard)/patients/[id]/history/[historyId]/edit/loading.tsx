import FormSkeleton from "@/components/shared/FormSkeleton"

export default function EditHistoryLoading() {
  return <FormSkeleton steps={4} tinted header label="Cargando la historia clínica…" />
}
