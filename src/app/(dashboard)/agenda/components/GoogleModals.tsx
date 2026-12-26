"use client"

// Los tres modales de Google Calendar en la Agenda:
// - connect: qué pasa antes de ir a Google (conectar o reconectar).
// - manage: la cuenta conectada, con "Sincronizar ahora" y "Desconectar".
// - disconnect: la confirmación antes de desconectar.

import Modal from "@/components/shared/Modal"
import { shortDate, timeAgo } from "@/lib/agenda-rules"
import { venezuelaDate } from "@/lib/venezuela-time"
import type { GoogleConnection } from "@/lib/google/calendar"

export type GoogleModalKind = "connect" | "manage" | "disconnect"

const secondaryBtn =
  "flex h-11 items-center justify-center gap-2 rounded-lg border border-primary px-6 text-sm font-semibold text-primary transition-colors hover:bg-primary/5 disabled:opacity-50"
const primaryBtn =
  "flex h-11 items-center justify-center gap-2 rounded-lg bg-gradient-to-br from-primary to-primary-container px-6 text-sm font-semibold text-white shadow-md transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed"
const dangerBtn =
  "flex h-11 items-center justify-center gap-2 rounded-lg bg-error px-6 text-sm font-semibold text-white transition-all hover:brightness-110 active:scale-[0.98] disabled:opacity-50"
const dangerGhostBtn =
  "flex h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold text-error transition-colors hover:bg-error-container/40 disabled:opacity-50"

const POINTS = [
  "Cada cita que agendes se copia a tu calendario principal.",
  "Si la cambias o la cancelas aquí, se actualiza allá.",
  "Morecedont solo crea, cambia y borra los eventos de tus citas.",
]

interface GoogleModalsProps {
  modal: GoogleModalKind | null
  connection: GoogleConnection
  now: Date
  syncing: boolean
  disconnecting: boolean
  onClose: () => void
  onSync: () => void
  onAskDisconnect: () => void
  onDisconnect: () => void
}

export default function GoogleModals({
  modal,
  connection,
  now,
  syncing,
  disconnecting,
  onClose,
  onSync,
  onAskDisconnect,
  onDisconnect,
}: GoogleModalsProps) {
  const broken = connection.status === "broken"

  if (modal === "connect") {
    return (
      <Modal
        open
        onClose={onClose}
        title={broken ? "Reconectar Google Calendar" : "Conectar Google Calendar"}
        size="sm"
        footer={
          <>
            <button type="button" onClick={onClose} className={secondaryBtn}>
              Cancelar
            </button>
            <a href="/api/google/auth" className={primaryBtn}>
              {broken ? "Reconectar con Google" : "Continuar con Google"}
            </a>
          </>
        }
      >
        <div className="flex flex-col gap-4 text-sm text-on-surface-variant">
          {broken ? (
            <div className="flex items-start gap-3 rounded-lg border border-warning-border bg-warning-surface p-3 text-on-warning-surface">
              <span aria-hidden="true" className="material-symbols-outlined text-warning">
                warning
              </span>
              <span>
                Google dejó de aceptar el permiso de Morecedont. Pasa si lo quitaste en tu cuenta de Google o si cambiaste la contraseña. Tus citas
                siguen guardadas aquí.
              </span>
            </div>
          ) : (
            <p>Tus citas de Morecedont aparecen también en tu Google Calendar, en el teléfono y en la computadora.</p>
          )}
          <ul className="flex flex-col gap-2">
            {POINTS.map((p) => (
              <li key={p} className="flex items-start gap-2">
                <span aria-hidden="true" className="material-symbols-outlined text-lg text-success">
                  check_circle
                </span>
                <span>{p}</span>
              </li>
            ))}
          </ul>
          <p className="text-secondary">Te llevamos a Google para que elijas tu cuenta y des el permiso. Después vuelves a la agenda.</p>
          {/* Con la conexión rota también se puede dejar de usar Google sin reconectar. */}
          {broken && (
            <div className="flex flex-wrap items-center justify-between gap-x-2 rounded-lg bg-surface-container-low pl-3">
              <span className="text-secondary">¿Ya no quieres usar Google Calendar?</span>
              <button type="button" onClick={onAskDisconnect} className={dangerGhostBtn}>
                Desconectar
              </button>
            </div>
          )}
        </div>
      </Modal>
    )
  }

  if (modal === "manage") {
    const since = connection.since ? shortDate(venezuelaDate(new Date(connection.since))) : null
    const last = connection.lastSyncAt ? timeAgo(new Date(connection.lastSyncAt).getTime(), now.getTime()) : null
    return (
      <Modal
        open
        onClose={onClose}
        title="Google Calendar"
        size="sm"
        footer={
          <>
            <button type="button" onClick={onAskDisconnect} className={dangerGhostBtn}>
              Desconectar
            </button>
            <button type="button" onClick={onSync} disabled={syncing} className={primaryBtn}>
              {syncing ? "Sincronizando…" : "Sincronizar ahora"}
            </button>
          </>
        }
      >
        <div className="flex flex-col gap-4 text-sm text-on-surface-variant">
          <div className="flex items-center gap-3 rounded-lg bg-surface-container-low p-3">
            <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full bg-success-accent" />
            <span className="flex min-w-0 flex-col">
              <b className="truncate text-on-surface">{connection.email ?? "Cuenta de Google"}</b>
              <small className="text-xs text-secondary">
                {since ? `Conectado desde el ${since}` : "Conectado"}
                {last ? ` · última copia ${last}` : ""}
              </small>
            </span>
          </div>
          <p>Tus citas se copian a tu calendario principal. Si alguna no se pudo copiar, la verás marcada en su detalle.</p>
        </div>
      </Modal>
    )
  }

  if (modal === "disconnect") {
    return (
      <Modal
        open
        onClose={onClose}
        title="¿Desconectar Google Calendar?"
        size="sm"
        dismissible={!disconnecting}
        footer={
          <>
            <button type="button" onClick={onClose} disabled={disconnecting} className={secondaryBtn}>
              Volver
            </button>
            <button type="button" onClick={onDisconnect} disabled={disconnecting} className={dangerBtn}>
              {disconnecting ? "Desconectando…" : "Desconectar"}
            </button>
          </>
        }
      >
        <p className="text-sm text-on-surface-variant">
          Tus citas nuevas ya no se copian. Las que ya están en tu calendario se quedan allá; bórralas en Google si no las quieres.
        </p>
      </Modal>
    )
  }

  return null
}
