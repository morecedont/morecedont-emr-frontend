"use client"

import { useCallback, useEffect, useState } from "react"
import { getPendingRequestsCount } from "@/lib/actions/admin"
import { refreshSidebar } from "@/lib/actions/sidebar"
import type { SidebarData } from "@/lib/data/sidebar"
import { ToastProvider } from "@/components/shared/Toast"
import Sidebar from "./Sidebar"
import TopBar from "./TopBar"
import { useMenuMini } from "./use-menu-mini"
import { useMinute } from "./use-minute"

interface DashboardShellProps {
  children: React.ReactNode
  doctorName: string
  doctorRole: string | null
  isAdmin: boolean
  /** Solicitudes de acceso esperando aprobación (0 si no es admin). */
  pendingRequests: number
  /** Citas de hoy y próxima cita, para el menú. */
  sidebar: SidebarData
  /** Instante en que el servidor armó la página (ms): el reloj del menú arranca de ahí. */
  serverNow: number
  /** Menú angosto en la última visita (cookie): el servidor lo dibuja así para que no salte. */
  menuMini: boolean
}

// Cada cuánto se vuelve a contar mientras la pestaña está a la vista.
const PENDING_REFRESH_MS = 60_000
const SIDEBAR_REFRESH_MS = 5 * 60_000

// El layout no se vuelve a renderizar al navegar: el número inicial viene del
// servidor y se actualiza cada minuto, al volver a la pestaña y cuando una action
// (aprobar, rechazar) refresca la página.
function usePendingRequests(initial: number, isAdmin: boolean) {
  const [count, setCount] = useState(initial)
  const [prevInitial, setPrevInitial] = useState(initial)
  if (initial !== prevInitial) {
    setPrevInitial(initial)
    setCount(initial)
  }

  useEffect(() => {
    if (!isAdmin) return
    const refresh = () => {
      if (document.visibilityState !== "visible") return
      getPendingRequestsCount().then(setCount).catch(() => {})
    }
    const id = setInterval(refresh, PENDING_REFRESH_MS)
    document.addEventListener("visibilitychange", refresh)
    return () => {
      clearInterval(id)
      document.removeEventListener("visibilitychange", refresh)
    }
  }, [isAdmin])

  return isAdmin ? count : 0
}

// Igual que las solicitudes: lo inicial viene del servidor y se renueva al volver a la
// pestaña, cada 5 minutos, cuando una action refresca la página y cuando la "próxima"
// cita ya empezó (para mostrar la que sigue).
function useSidebarData(initial: SidebarData, nowMs: number) {
  const key = `${initial.todayCount}|${initial.next?.id ?? ""}|${initial.next?.scheduledAt ?? ""}`
  const [data, setData] = useState(initial)
  const [prevKey, setPrevKey] = useState(key)
  if (key !== prevKey) {
    setPrevKey(key)
    setData(initial)
  }

  const refresh = useCallback(() => {
    if (document.visibilityState !== "visible") return
    refreshSidebar()
      .then((fresh) => {
        if (fresh) setData(fresh)
      })
      .catch(() => {})
  }, [])

  useEffect(() => {
    const id = setInterval(refresh, SIDEBAR_REFRESH_MS)
    document.addEventListener("visibilitychange", refresh)
    return () => {
      clearInterval(id)
      document.removeEventListener("visibilitychange", refresh)
    }
  }, [refresh])

  const nextStarted = data.next !== null && new Date(data.next.scheduledAt).getTime() <= nowMs
  useEffect(() => {
    if (nextStarted) refresh()
  }, [nextStarted, refresh])

  return data
}

export default function DashboardShell({
  children,
  doctorName,
  doctorRole,
  isAdmin,
  pendingRequests,
  sidebar,
  serverNow,
  menuMini,
}: DashboardShellProps) {
  const [panelOpen, setPanelOpen] = useState(false)
  const pending = usePendingRequests(pendingRequests, isAdmin)
  const nowMs = useMinute(serverNow)
  const { todayCount, next } = useSidebarData(sidebar, nowMs)
  const { mini, wide, toggle } = useMenuMini(menuMini)

  // En celular, Escape cierra el panel.
  useEffect(() => {
    if (!panelOpen) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPanelOpen(false)
    }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [panelOpen])

  // Si la ventana se agranda con el panel abierto, ya no hace falta.
  const open = panelOpen && !wide

  return (
    <ToastProvider>
      <div className="min-h-screen bg-canvas md:flex md:gap-4 md:p-4">
        {/* Fondo oscuro detrás del panel (solo celular) */}
        {open && (
          <div
            className="fixed inset-0 z-30 bg-navy/45 md:hidden"
            onClick={() => setPanelOpen(false)}
            aria-hidden="true"
          />
        )}

        <Sidebar
          open={open}
          onClose={() => setPanelOpen(false)}
          wide={wide}
          mini={mini}
          onToggle={toggle}
          isAdmin={isAdmin}
          doctorName={doctorName}
          doctorRole={doctorRole}
          pendingRequests={pending}
          todayCount={todayCount}
          next={next}
          nowMs={nowMs}
        />

        <div className="min-w-0 flex-1">
          <TopBar
            onMenuClick={() => setPanelOpen(true)}
            pendingRequests={pending}
            doctorName={doctorName}
            doctorRole={doctorRole}
          />
          <main className="min-h-screen md:min-h-0">{children}</main>
        </div>
      </div>
    </ToastProvider>
  )
}
