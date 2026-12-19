"use server"

import { requireActiveProfile } from "@/lib/session"
import { getSidebarData, type SidebarData } from "@/lib/data/sidebar"

// Vuelve a leer lo del menú lateral (citas de hoy y la próxima cita). El layout no se
// renderiza de nuevo al navegar, así que el cliente lo pide cada tanto.
export async function refreshSidebar(): Promise<SidebarData | null> {
  const profile = await requireActiveProfile()
  if (!profile) return null
  return getSidebarData(profile.id)
}
