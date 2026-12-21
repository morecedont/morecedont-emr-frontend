"use client"

// Tarjeta de Google Calendar de la Agenda, con sus tres estados:
// conectado, sin conectar y conexión perdida.

import { timeAgo } from "@/lib/agenda-rules"
import type { GoogleConnection } from "@/lib/google/calendar"

interface GoogleCardProps {
  connection: GoogleConnection
  now: Date
  syncing: boolean
  onConnect: () => void
  onManage: () => void
  onSync: () => void
}

export default function GoogleCard({ connection, now, syncing, onConnect, onManage, onSync }: GoogleCardProps) {
  const { status } = connection

  if (status === "on") {
    const last = connection.lastSyncAt ? timeAgo(new Date(connection.lastSyncAt).getTime(), now.getTime()) : null
    return (
      <section className="flex items-center gap-2 rounded-xl border border-outline-variant/10 bg-surface-container-lowest p-2 shadow-sm" aria-label="Google Calendar">
        <button
          type="button"
          onClick={onManage}
          aria-label="Google Calendar: conectado. Ver la conexión"
          className="flex h-auto min-h-11 min-w-0 flex-1 items-center gap-3 rounded-lg p-2 text-left transition-colors hover:bg-surface-container-low"
        >
          <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full bg-success-accent" />
          <span className="flex min-w-0 flex-col">
            <b className="text-sm text-on-surface">Google Calendar</b>
            <small className="truncate text-xs text-secondary">{last ? `Conectado · ${last}` : "Conectado"}</small>
          </span>
        </button>
        <button
          type="button"
          onClick={onSync}
          disabled={syncing}
          className="flex h-11 shrink-0 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-primary transition-colors hover:bg-primary/5 disabled:opacity-50"
        >
          <span aria-hidden="true" className={`material-symbols-outlined text-lg ${syncing ? "animate-spin" : ""}`}>
            sync
          </span>
          {syncing ? "Sincronizando…" : "Sincronizar"}
        </button>
      </section>
    )
  }

  const broken = status === "broken"
  return (
    <section
      className={`flex items-center gap-3 rounded-xl border p-3 shadow-sm ${
        broken ? "border-warning-border bg-warning-surface" : "border-outline-variant/10 bg-surface-container-lowest"
      }`}
      aria-label="Google Calendar"
    >
      <span
        aria-hidden="true"
        className={`material-symbols-outlined grid h-10 w-10 shrink-0 place-items-center rounded-lg ${
          broken ? "bg-warning-container text-warning" : "bg-surface-container text-secondary"
        }`}
      >
        {broken ? "warning" : "calendar_add_on"}
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <b className="text-sm text-on-surface">Google Calendar</b>
        <small className={`text-xs ${broken ? "text-on-warning-surface" : "text-secondary"}`}>{broken ? "Se perdió la conexión" : "Sin conectar"}</small>
      </span>
      <button
        type="button"
        onClick={onConnect}
        className="flex h-11 shrink-0 items-center rounded-lg px-3 text-sm font-semibold text-primary transition-colors hover:bg-primary/5"
      >
        {broken ? "Reconectar" : "Conectar"}
      </button>
    </section>
  )
}
