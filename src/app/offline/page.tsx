import Image from "next/image"

export const dynamic = "force-static"

export const metadata = {
  title: "Sin conexión — Morecedont",
}

export default function OfflinePage() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4 bg-surface-container-low px-6 text-center">
      <Image
        src="/morecedont-logo.svg"
        alt="Morecedont"
        width={64}
        height={64}
        priority
      />
      <h1 className="text-xl font-bold text-on-surface tracking-tight">
        Sin conexión
      </h1>
      <p className="max-w-sm text-sm text-secondary">
        No pudimos cargar esta página porque no hay conexión y todavía no
        está guardada en este dispositivo. Tus historias clínicas guardadas
        se sincronizan solas al reconectar.
      </p>
    </div>
  )
}
