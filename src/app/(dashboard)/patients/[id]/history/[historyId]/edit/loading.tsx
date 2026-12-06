import FormSkeleton from "@/components/shared/FormSkeleton"

export default function EditHistoryLoading() {
  return <FormSkeleton steps={4} label="Cargando la historia clínica…" />
}
