"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import type { SidebarNextAppointment } from "@/lib/data/sidebar"
import { nextAppointmentLabel } from "@/lib/inicio-time"
import AccountMenu from "./AccountMenu"

type NavItem = {
  href: string
  icon: string
  label: string
  hidden?: boolean
}

const SECTIONS: { title: string; adminOnly?: boolean; items: NavItem[] }[] = [
  {
    title: "Consultorio",
    items: [
      { href: "/dashboard", icon: "dashboard", label: "Inicio" },
      { href: "/agenda", icon: "calendar_month", label: "Agenda" },
      { href: "/patients", icon: "person", label: "Pacientes" },
      // Oculta hasta su tarjeta del rediseño.
      { href: "/clinics", icon: "medical_services", label: "Clínicas", hidden: true },
    ],
  },
  {
    title: "Administración",
    adminOnly: true,
    items: [{ href: "/solicitudes", icon: "person_check", label: "Solicitudes" }],
  },
]

interface SidebarProps {
  /** Panel abierto (solo cuenta en celular; en pantalla ancha el menú siempre está a la vista). */
  open: boolean
  onClose: () => void
  /** Pantalla ancha: el menú es una columna fija. */
  wide: boolean
  /** Menú angosto, solo íconos (solo pantalla ancha). */
  mini: boolean
  onToggle: () => void
  isAdmin: boolean
  doctorName: string
  doctorRole: string | null
  /** Solicitudes esperando aprobación (admin). */
  pendingRequests: number
  /** Citas de hoy sin canceladas. */
  todayCount: number
  /** Próxima cita abierta que todavía no empieza. */
  next: SidebarNextAppointment | null
  /** Hora actual (ms), cambia cada minuto. */
  nowMs: number
}

export default function Sidebar({
  open,
  onClose,
  wide,
  mini,
  onToggle,
  isAdmin,
  doctorName,
  doctorRole,
  pendingRequests,
  todayCount,
  next,
  nowMs,
}: SidebarProps) {
  const pathname = usePathname()

  // Número junto al ítem: "2 hoy" en Agenda, "3 por revisar" en Solicitudes; sin número, no aparece.
  const counts: Record<string, { n: number; text: string }> = {
    "/agenda": { n: todayCount, text: `${todayCount} hoy` },
    "/solicitudes": { n: pendingRequests, text: `${pendingRequests} por revisar` },
  }

  const nextStart = next ? new Date(next.scheduledAt) : null
  const showNext = !mini && next !== null && nextStart !== null && nextStart.getTime() > nowMs

  return (
    <aside
      inert={!wide && !open}
      aria-label="Menú principal"
      className={`fixed bottom-3 left-3 top-3 z-40 flex w-75 max-w-[calc(100vw-3rem)] flex-col rounded-3xl bg-navy px-4 py-5 text-on-primary transition-transform duration-300 motion-reduce:transition-none md:sticky md:bottom-auto md:left-auto md:top-4 md:z-auto md:h-[calc(100dvh-2rem)] md:shrink-0 md:translate-x-0 md:transition-none ${
        open ? "translate-x-0" : "-translate-x-[calc(100%+1.5rem)]"
      } ${mini ? "md:w-23 md:px-3" : "md:w-66"}`}
    >
      {/* Logo: en pantalla ancha alterna menú completo / angosto; en celular cierra el panel */}
      <div className={`flex items-center gap-3 p-1.5 ${mini ? "justify-center" : ""}`}>
        <button
          type="button"
          onClick={wide ? onToggle : onClose}
          aria-label={wide && mini ? "Abrir menú" : "Cerrar menú"}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand shadow-glow transition-all hover:brightness-110 active:scale-95"
        >
          <span className="material-symbols-filled text-[24px] text-on-primary" aria-hidden="true">
            medical_services
          </span>
        </button>
        {!mini && (
          <div className="min-w-0">
            <p className="font-display text-lg font-extrabold leading-tight text-on-primary">Morecedont</p>
            <p className="truncate text-xs text-navy-text-soft">Sonrisas Inteligentes</p>
          </div>
        )}
      </div>

      <nav aria-label="Principal" className="-mx-1 mt-6 min-h-0 flex-1 space-y-5 overflow-y-auto px-1 pb-2">
        {SECTIONS.map((section) => {
          if (section.adminOnly && !isAdmin) return null
          const items = section.items.filter((item) => !item.hidden)
          if (items.length === 0) return null

          return (
            <div key={section.title}>
              {!mini && (
                <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-navy-text">
                  {section.title}
                </p>
              )}
              <div className="space-y-1">
                {items.map((item) => {
                  const isActive =
                    pathname === item.href ||
                    (item.href !== "/dashboard" && pathname.startsWith(item.href + "/"))
                  const count = counts[item.href]
                  const showCount = count !== undefined && count.n > 0

                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={onClose}
                      aria-current={isActive ? "page" : undefined}
                      title={mini ? item.label : undefined}
                      className={`relative flex font-semibold transition-colors ${
                        mini
                          ? "h-16 flex-col items-center justify-center gap-1 rounded-2xl text-xs"
                          : "h-11.5 items-center gap-3 rounded-xl px-3 text-sm"
                      } ${
                        isActive
                          ? "bg-brand text-on-primary shadow-glow"
                          : "text-navy-nav hover:bg-navy-raised hover:text-on-primary"
                      }`}
                    >
                      <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
                        {item.icon}
                      </span>
                      {item.label}
                      {showCount &&
                        (mini ? (
                          <>
                            <span
                              aria-hidden="true"
                              className="absolute right-2 top-1.5 flex h-4.5 min-w-4.5 items-center justify-center rounded-full bg-sky px-1 text-[11px] font-bold leading-none text-navy"
                            >
                              {count.n > 99 ? "99+" : count.n}
                            </span>
                            <span className="sr-only">, {count.text}</span>
                          </>
                        ) : (
                          <span className="ml-auto rounded-full bg-navy-chip px-2 py-0.5 text-xs font-semibold text-sky-soft">
                            {count.text}
                          </span>
                        ))}
                    </Link>
                  )
                })}
              </div>
            </div>
          )
        })}
      </nav>

      {showNext && next && nextStart && (
        <div className="mb-4 rounded-2xl bg-navy-raised p-4">
          <p className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-sky-soft">
            <span className="h-2 w-2 shrink-0 rounded-full bg-brand-soft" aria-hidden="true" />
            <span className="truncate">Próxima · {nextAppointmentLabel(nextStart, new Date(nowMs))}</span>
          </p>
          <p className="mt-2 truncate text-[15px] font-bold text-on-primary">{next.patientName}</p>
          {next.treatment && <p className="truncate text-sm text-navy-link">{next.treatment}</p>}
          {/* El detalle de la cita llega con su tarjeta (04): por ahora abre la agenda. */}
          <Link
            href="/agenda"
            onClick={onClose}
            className="mt-3 inline-flex h-11 items-center gap-1 text-sm font-semibold text-sky-soft transition-colors hover:text-on-primary"
          >
            Ver cita
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              arrow_forward
            </span>
          </Link>
        </div>
      )}

      {/* Sin línea arriba (regla "No-Line"): la cuenta se separa con espacio. */}
      <div className="mt-2">
        <AccountMenu mini={mini} doctorName={doctorName} doctorRole={doctorRole} />
      </div>
    </aside>
  )
}
