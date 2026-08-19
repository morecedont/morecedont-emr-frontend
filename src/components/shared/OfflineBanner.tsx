"use client"

import { useOnline } from "@/lib/offline/useOnline"

export default function OfflineBanner() {
  const online = useOnline()

  if (online) return null

  return (
    <div className="flex items-center justify-center gap-2 bg-amber-50 px-4 py-2 text-center text-xs font-medium text-amber-accent">
      <span className="material-symbols-outlined text-sm">cloud_off</span>
      Sin conexión — tus cambios se guardan en este dispositivo
    </div>
  )
}
