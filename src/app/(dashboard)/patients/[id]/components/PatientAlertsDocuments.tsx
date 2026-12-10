"use client"

import Link from "next/link"
import Image from "next/image"
import { formatDistanceToNow } from "date-fns"
import { es } from "date-fns/locale"

export type AlertData = {
  hasAllergy: boolean
  hasEasyBleeding: boolean
  createdAt: string | null
}

export type AttachmentData = {
  id: string
  fileName: string
  fileType: string | null
  uploadedAt: string
  signedUrl?: string | null
  historyId?: string
}

interface PatientAlertsDocumentsProps {
  alerts: AlertData
  attachments: AttachmentData[]
  patientId: string
}

export default function PatientAlertsDocuments({ alerts, attachments, patientId }: PatientAlertsDocumentsProps) {
  const hasAlerts = alerts.hasAllergy || alerts.hasEasyBleeding

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {/* Alerts card */}
      <div className="bg-white rounded-xl border border-outline-variant/10 p-5">
        <div className="flex items-center gap-2 mb-4">
          <span className="material-symbols-outlined text-error text-[18px]">warning</span>
          <p className="text-[10px] font-bold uppercase tracking-widest text-error">Alertas</p>
        </div>

        {!hasAlerts ? (
          <p className="text-sm text-secondary">Sin alertas registradas</p>
        ) : (
          <div className="space-y-2">
            {alerts.hasAllergy && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-red-50 text-red-600 text-xs font-bold rounded-full uppercase tracking-wide mr-2">
                <span className="material-symbols-outlined text-[12px]">warning</span>
                Alergia confirmada
              </span>
            )}
            {alerts.hasEasyBleeding && (
              <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-orange-50 text-orange-600 text-xs font-bold rounded-full uppercase tracking-wide">
                <span className="material-symbols-outlined text-[12px]">water_drop</span>
                Sangrado fácil
              </span>
            )}
            {alerts.createdAt && (
              <p className="text-xs text-secondary mt-2">
                Registrado{" "}
                {formatDistanceToNow(new Date(alerts.createdAt), { addSuffix: true, locale: es })}
              </p>
            )}
          </div>
        )}
      </div>

      {/* Documents card */}
      <div className="bg-white rounded-xl border border-outline-variant/10 p-5">
        <div className="flex items-center gap-2 mb-4">
          <span className="material-symbols-outlined text-secondary text-[18px]">attach_file</span>
          <p className="text-[10px] font-bold uppercase tracking-widest text-secondary">Documentos</p>
        </div>

        {attachments.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-4 text-center">
            <div className="w-16 h-16 rounded-full bg-surface-container-low flex items-center justify-center">
              <span aria-hidden="true" className="material-symbols-outlined text-outline text-3xl">attach_file</span>
            </div>
            <p className="font-bold text-on-surface">Sin archivos</p>
            <p className="text-sm text-secondary">Los archivos se adjuntan desde cada historia clínica.</p>
          </div>
        ) : (
          <div className="space-y-2">
            {attachments.map((a) => (
              <div key={a.id} className="flex items-center gap-2 text-sm">
                {a.signedUrl && a.fileType?.startsWith("image/") ? (
                  <Image
                    src={a.signedUrl}
                    alt={a.fileName}
                    width={32}
                    height={32}
                    unoptimized
                    className="w-8 h-8 rounded object-cover shrink-0"
                  />
                ) : (
                  <span className="material-symbols-outlined text-[16px] text-secondary shrink-0">
                    description
                  </span>
                )}
                <span className="text-on-surface truncate">{a.fileName}</span>
              </div>
            ))}
            <Link
              href={`/patients/${patientId}/files`}
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline mt-2"
            >
              Ver archivos recientes
              <span className="material-symbols-outlined text-[12px]">arrow_forward</span>
            </Link>
          </div>
        )}
      </div>
    </div>
  )
}
