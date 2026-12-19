"use client"

import { useState, useMemo } from "react"
import Link from "next/link"
import Image from "next/image"
import { format } from "date-fns"
import { es } from "date-fns/locale"
import { formatDistanceToNow } from "date-fns"
import type { PatientAttachmentRecord, AttachmentRecord } from "@/lib/actions/attachments"
import { deleteAttachment } from "@/lib/actions/attachments"
import FilePreviewModal from "@/components/shared/FilePreviewModal"
import { getFileCategory } from "@/lib/storage-utils"

type FilterType = "all" | "image" | "pdf" | "dicom"

interface Props {
  patient: { id: string; full_name: string }
  attachments: PatientAttachmentRecord[]
  patientId: string
  /** Solo el doctor actual del paciente borra archivos (no quien tiene acceso compartido). */
  canDelete: boolean
}

export default function PatientFilesGallery({ patient, attachments: initialAttachments, patientId, canDelete }: Props) {
  const [attachments, setAttachments] = useState(initialAttachments)
  const [activeFilter, setActiveFilter] = useState<FilterType>("all")
  const [previewFile, setPreviewFile] = useState<PatientAttachmentRecord | null>(null)
  const [previewFiles, setPreviewFiles] = useState<PatientAttachmentRecord[]>([])
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  async function handleDelete(attachmentId: string) {
    setDeletingId(attachmentId)
    const result = await deleteAttachment(attachmentId, patientId)
    setDeletingId(null)
    setConfirmDeleteId(null)
    if (!result.error) {
      setAttachments((prev) => prev.filter((a) => a.id !== attachmentId))
    }
  }

  const filteredAttachments = useMemo(() => {
    if (activeFilter === "all") return attachments
    return attachments.filter(
      (a) => getFileCategory(a.fileType, a.fileName) === activeFilter
    )
  }, [attachments, activeFilter])

  const groupedByHistory = useMemo(() => {
    const groups: Record<
      string,
      {
        historyId: string
        historyCreatedAt: string
        clinicName: string | null
        files: PatientAttachmentRecord[]
      }
    > = {}

    filteredAttachments.forEach((att) => {
      if (!groups[att.historyId]) {
        groups[att.historyId] = {
          historyId: att.historyId,
          historyCreatedAt: att.historyCreatedAt,
          clinicName: att.clinicName,
          files: [],
        }
      }
      groups[att.historyId].files.push(att)
    })

    return Object.values(groups).sort(
      (a, b) =>
        new Date(b.historyCreatedAt).getTime() -
        new Date(a.historyCreatedAt).getTime()
    )
  }, [filteredAttachments])

  const uniqueHistoryCount = useMemo(() => {
    const ids = new Set(attachments.map((a) => a.historyId))
    return ids.size
  }, [attachments])

  function openPreview(file: PatientAttachmentRecord, groupFiles: PatientAttachmentRecord[]) {
    setPreviewFile(file)
    setPreviewFiles(groupFiles)
  }

  const filterLabels: { key: FilterType; label: string; empty: string }[] = [
    { key: "all", label: "Todos", empty: "No hay archivos" },
    { key: "image", label: "Imágenes", empty: "No hay imágenes" },
    { key: "pdf", label: "PDFs", empty: "No hay archivos PDF" },
    { key: "dicom", label: "DICOM", empty: "No hay archivos DICOM" },
  ]

  return (
    <div className="min-h-screen bg-surface-container-low">
      <div className="px-4 sm:px-6 lg:px-8 pt-4 pb-2">
        <nav className="flex items-center gap-1.5 text-xs font-medium text-secondary flex-wrap">
          <Link href="/patients" className="hover:text-primary transition-colors">
            Pacientes
          </Link>
          <span className="material-symbols-outlined text-[14px]">chevron_right</span>
          <Link
            href={`/patients/${patientId}`}
            className="hover:text-primary transition-colors truncate max-w-[120px]"
          >
            {patient.full_name}
          </Link>
          <span className="material-symbols-outlined text-[14px]">chevron_right</span>
          <span className="text-on-surface font-semibold">Archivos</span>
        </nav>
      </div>

      <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto space-y-6">
        {/* Header */}
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-on-surface">
            Archivos de {patient.full_name}
          </h1>
          {attachments.length > 0 && (
            <p className="text-sm text-secondary mt-1">
              {attachments.length} {attachments.length === 1 ? "archivo" : "archivos"} en{" "}
              {uniqueHistoryCount}{" "}
              {uniqueHistoryCount === 1 ? "historia clínica" : "historias clínicas"}
            </p>
          )}
        </div>

        {/* Filters + empty state */}
        {attachments.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-20 text-center">
            <div className="w-16 h-16 rounded-full bg-surface-container-lowest flex items-center justify-center">
              <span aria-hidden="true" className="material-symbols-outlined text-outline text-3xl">attach_file</span>
            </div>
            <p className="font-bold text-on-surface">Este paciente no tiene archivos</p>
            <p className="text-sm text-secondary">Los archivos se adjuntan desde cada historia clínica.</p>
            <Link href={`/patients/${patientId}`} className="h-11 px-5 inline-flex items-center gap-2 bg-sidebar-active text-white text-sm font-semibold rounded-lg hover:bg-sidebar-active/90 transition-colors">
              Ver historias
            </Link>
          </div>
        ) : (
          <>
            {/* Filter row */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {filterLabels.map(({ key, label }) => (
                <button
                  key={key}
                  onClick={() => setActiveFilter(key)}
                  className={`shrink-0 rounded-full px-4 py-1.5 text-sm font-semibold transition-colors ${
                    activeFilter === key
                      ? "bg-primary text-white"
                      : "bg-surface-container text-on-surface-variant hover:bg-surface-container-high"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* No results for filter */}
            {groupedByHistory.length === 0 ? (
              <div className="flex flex-col items-center gap-3 py-16 text-center">
                <div className="w-16 h-16 rounded-full bg-surface-container-lowest flex items-center justify-center">
                  <span aria-hidden="true" className="material-symbols-outlined text-outline text-3xl">filter_list</span>
                </div>
                <p className="font-bold text-on-surface">Sin resultados</p>
                <p className="text-sm text-secondary">{filterLabels.find((f) => f.key === activeFilter)?.empty} para este paciente.</p>
                <button type="button" onClick={() => setActiveFilter("all")} className="h-11 px-5 inline-flex items-center gap-2 bg-sidebar-active text-white text-sm font-semibold rounded-lg hover:bg-sidebar-active/90 transition-colors">
                  <span aria-hidden="true" className="material-symbols-outlined text-[16px]">close</span>
                  Limpiar filtros
                </button>
              </div>
            ) : (
              <div className="space-y-8">
                {groupedByHistory.map((group) => (
                  <div key={group.historyId}>
                    {/* Group header */}
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-4">
                      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                        <span className="text-sm font-semibold text-on-surface">
                          Historia Clínica —{" "}
                          {format(new Date(group.historyCreatedAt), "MMM yyyy", { locale: es })}
                        </span>
                        {group.clinicName && (
                          <span className="bg-surface-container text-on-surface-variant text-xs px-2 py-0.5 rounded-full">
                            {group.clinicName}
                          </span>
                        )}
                        <span className="text-xs text-outline">
                          {group.files.length}{" "}
                          {group.files.length === 1 ? "archivo" : "archivos"}
                        </span>
                      </div>
                      <Link
                        href={`/patients/${patientId}/history/${group.historyId}`}
                        className="text-xs text-primary hover:underline flex items-center gap-1 self-start sm:self-auto"
                      >
                        Ver historia
                        <span className="material-symbols-outlined text-[12px]">arrow_forward</span>
                      </Link>
                    </div>

                    {/* File grid */}
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3 sm:gap-4">
                      {group.files.map((file) => {
                        const category = getFileCategory(file.fileType, file.fileName)
                        const isConfirming = confirmDeleteId === file.id
                        const isDeleting = deletingId === file.id

                        return (
                          <div
                            key={file.id}
                            className="group bg-white rounded-xl border border-outline-variant/10 overflow-hidden flex flex-col"
                          >
                            {/* Thumbnail — clickable for preview */}
                            <button
                              aria-label={`Ver archivo ${file.fileName}`}
                              onClick={() => openPreview(file, group.files)}
                              className="aspect-square relative overflow-hidden w-full hover:opacity-90 transition-opacity"
                            >
                              {category === "image" && file.signedUrl ? (
                                <Image
                                  src={file.signedUrl}
                                  alt={file.fileName}
                                  fill
                                  unoptimized
                                  sizes="(min-width: 768px) 25vw, 50vw"
                                  className="object-cover"
                                />
                              ) : category === "pdf" ? (
                                <div className="w-full h-full bg-surface-container flex flex-col items-center justify-center gap-2">
                                  <span className="material-symbols-outlined text-primary text-[40px]" aria-hidden="true">
                                    picture_as_pdf
                                  </span>
                                  <span className="text-xs font-bold text-primary uppercase tracking-widest">
                                    PDF
                                  </span>
                                </div>
                              ) : category === "dicom" ? (
                                <div className="w-full h-full bg-brand-footer flex flex-col items-center justify-center gap-2">
                                  <span className="material-symbols-outlined text-white/70 text-[40px]" aria-hidden="true">
                                    biotech
                                  </span>
                                  <span className="text-xs font-bold text-white/70 uppercase tracking-widest">
                                    DICOM
                                  </span>
                                </div>
                              ) : (
                                <div className="w-full h-full bg-surface-container flex flex-col items-center justify-center gap-2">
                                  <span className="material-symbols-outlined text-secondary text-[40px]" aria-hidden="true">
                                    draft
                                  </span>
                                </div>
                              )}
                            </button>

                            {/* Info + actions */}
                            <div className="p-2.5 flex flex-col gap-2">
                              <div>
                                <p className="text-xs font-semibold text-on-surface truncate">
                                  {file.fileName}
                                </p>
                                <p className="text-[11px] text-secondary mt-0.5">
                                  {formatDistanceToNow(new Date(file.uploadedAt), {
                                    addSuffix: true,
                                    locale: es,
                                  })}
                                </p>
                              </div>

                              {!canDelete ? null : isConfirming ? (
                                <div className="flex items-center gap-1.5">
                                  <p className="text-[11px] text-error flex-1">¿Eliminar?</p>
                                  <button
                                    onClick={() => handleDelete(file.id)}
                                    disabled={isDeleting}
                                    className="h-7 px-2.5 text-[11px] font-bold text-white bg-error rounded-lg hover:bg-error/90 transition-colors disabled:opacity-60"
                                  >
                                    {isDeleting ? "..." : "Sí"}
                                  </button>
                                  <button
                                    onClick={() => setConfirmDeleteId(null)}
                                    className="h-7 px-2.5 text-[11px] font-semibold text-secondary border border-outline-variant/30 rounded-lg hover:bg-surface-container transition-colors"
                                  >
                                    No
                                  </button>
                                </div>
                              ) : (
                                <button
                                  onClick={() => setConfirmDeleteId(file.id)}
                                  className="h-7 w-full flex items-center justify-center gap-1 text-[11px] font-semibold text-error/60 border border-outline-variant/20 rounded-lg hover:bg-error/5 hover:text-error transition-colors"
                                >
                                  <span className="material-symbols-outlined text-[14px]">delete</span>
                                  Eliminar
                                </button>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <FilePreviewModal
        isOpen={!!previewFile}
        file={previewFile as AttachmentRecord | null}
        allFiles={previewFiles as AttachmentRecord[]}
        onClose={() => setPreviewFile(null)}
        onNavigate={(f) => {
          const found = previewFiles.find((pf) => pf.id === f.id)
          if (found) setPreviewFile(found)
        }}
      />
    </div>
  )
}
