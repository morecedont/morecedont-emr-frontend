"use client"

import { useEffect, useState } from "react"
import { getPendingRequestsCount } from "@/lib/actions/admin"
import { ToastProvider } from "@/components/shared/Toast"
import Sidebar from "./Sidebar"
import TopBar from "./TopBar"

interface DashboardShellProps {
  children: React.ReactNode
  doctorName: string
  doctorRole: string | null
  isAdmin: boolean
  /** Solicitudes de acceso esperando aprobación (0 si no es admin). */
  pendingRequests: number
}

// Cada cuánto se vuelve a contar mientras la pestaña está a la vista.
const PENDING_REFRESH_MS = 60_000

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

export default function DashboardShell({
  children,
  doctorName,
  doctorRole,
  isAdmin,
  pendingRequests,
}: DashboardShellProps) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const pending = usePendingRequests(pendingRequests, isAdmin)

  return (
    <ToastProvider>
    <div className="min-h-screen bg-background">
      {/* Mobile overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-30 lg:hidden"
          onClick={() => setSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar — fixed on desktop, slide-in overlay on mobile */}
      <div
        className={`fixed left-0 top-0 h-full z-40 transition-transform duration-300 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        } lg:translate-x-0`}
      >
        <Sidebar onClose={() => setSidebarOpen(false)} isAdmin={isAdmin} pendingRequests={pending} />
      </div>

      {/* Content shifted right on desktop */}
      <div className="lg:pl-64">
        <TopBar
          onMenuClick={() => setSidebarOpen(true)}
          pendingRequests={pending}
          doctorName={doctorName}
          doctorRole={doctorRole}
        />
        <main className="pt-16 min-h-screen">{children}</main>
      </div>
    </div>
    </ToastProvider>
  )
}
