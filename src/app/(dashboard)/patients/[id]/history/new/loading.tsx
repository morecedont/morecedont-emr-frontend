import HistorySkeleton from "../[historyId]/components/HistorySkeleton"

// Esta ruta crea (o reusa) el borrador y lleva a su detalle: se muestra la
// misma silueta que la historia, para que la pantalla no cambie al llegar.
export default function NewHistoryLoading() {
  return <HistorySkeleton label="Creando la historia clínica…" />
}
