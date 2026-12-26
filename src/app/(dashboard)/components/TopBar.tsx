"use client"

import Link from "next/link"
import { initials } from "@/lib/initials"

interface TopBarProps {
  onMenuClick: () => void
  /** Solicitudes pendientes (admin): punto sobre el botón del menú, porque el contador queda dentro del panel. */
  pendingRequests: number
  doctorName: string
  doctorRole: string | null
}

// Barra superior solo en celular: abre el menú, lleva el logo y el avatar, que va a Mi perfil
// (Cerrar sesión queda en la cuenta, al pie del menú). Desde 768 px el menú lateral está a la
// vista y no hay barra.
export default function TopBar({ onMenuClick, pendingRequests, doctorName, doctorRole }: TopBarProps) {
  return (
    <header className="sticky top-0 z-20 flex items-center gap-3 bg-navy px-3.5 py-2.5 text-on-primary md:hidden">
      <button
        type="button"
        onClick={onMenuClick}
        aria-label="Abrir menú"
        className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-navy-raised transition-colors hover:bg-navy-chip"
      >
        <span className="material-symbols-outlined" aria-hidden="true">menu</span>
        {pendingRequests > 0 && (
          <>
            <span className="absolute right-2 top-2 h-2.5 w-2.5 rounded-full bg-sky" aria-hidden="true" />
            <span className="sr-only">
              , {pendingRequests} {pendingRequests === 1 ? "solicitud por revisar" : "solicitudes por revisar"}
            </span>
          </>
        )}
      </button>

      <div className="flex min-w-0 items-center gap-2">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand shadow-glow">
          <span className="material-symbols-filled text-[20px] text-on-primary" aria-hidden="true">
            medical_services
          </span>
        </span>
        <span className="truncate font-display text-[17px] font-extrabold">Morecedont</span>
      </div>

      <Link
        href="/perfil"
        aria-label={`Mi perfil: ${doctorName}${doctorRole ? `, ${doctorRole}` : ""}`}
        className="ml-auto flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-transform active:scale-95"
      >
        <span
          aria-hidden="true"
          className="flex h-10 w-10 items-center justify-center rounded-full bg-brand text-sm font-bold text-on-primary ring-2 ring-brand-soft/60"
        >
          {initials(doctorName)}
        </span>
      </Link>
    </header>
  )
}
