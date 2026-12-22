"use client"

import Link from "next/link"
import { inicioHeader } from "@/lib/inicio-time"
import { time12 } from "@/lib/inicio-rules"
import { useMinute } from "../../components/use-minute"

interface InicioHeaderProps {
  /** Nombre completo de la cuenta: el saludo usa solo el primer nombre. */
  fullName: string
  /** Citas de hoy sin canceladas: inicio y fin (ISO). */
  appointments: { start: string; end: string }[]
  /** Instante en que el servidor armó la página (ms). */
  serverNow: number
}

// Saludo, fecha, hora y la línea de las citas de hoy, en la hora de Venezuela. Se
// actualiza al cambiar el minuto.
export default function InicioHeader({ fullName, appointments, serverNow }: InicioHeaderProps) {
  const nowMs = useMinute(serverNow)
  const header = inicioHeader(
    appointments.map((a) => ({ start: new Date(a.start), end: new Date(a.end) })),
    new Date(nowMs),
    fullName,
  )

  return (
    <header className="flex flex-col gap-5 pb-1 pt-2">
      <div className="flex flex-col gap-1.5">
        <p className="text-[13px] font-semibold text-brand">
          {header.dayLine}
          <span className="mx-2 text-sky-soft" aria-hidden="true">·</span>
          <time dateTime={header.time} className="tabular-nums">{time12(header.time)}</time>
        </p>
        <h1 className="font-display text-3xl font-extrabold tracking-tight text-navy sm:text-4xl">
          {header.greeting}
        </h1>
        <p className="text-[15px] text-muted">{header.line}</p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5 md:flex-nowrap">
        <form action="/patients" role="search" className="flex h-11.5 w-full items-center gap-2 rounded-[14px] bg-surface-container-lowest pl-4 pr-2.5 shadow-sm transition-shadow focus-within:ring-2 focus-within:ring-brand md:max-w-115 md:flex-1">
          <span className="material-symbols-outlined text-[20px] text-muted" aria-hidden="true">search</span>
          <input
            type="search"
            name="search"
            aria-label="Buscar pacientes"
            placeholder="Buscar paciente o cédula"
            autoComplete="off"
            className="h-full min-w-0 flex-1 bg-transparent text-base text-navy outline-none placeholder:text-muted"
          />
        </form>

        <Link
          href="/agenda"
          className="flex h-11.5 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-[14px] bg-surface-container-lowest px-3 text-sm sm:px-4.5 font-semibold text-navy shadow-sm transition-all hover:-translate-y-px hover:bg-brand-tint hover:text-brand-deep active:scale-[0.97] motion-reduce:transform-none md:ml-auto md:flex-none"
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">calendar_month</span>
          Agendar cita
        </Link>
        <Link
          href="/patients/new"
          className="flex h-11.5 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-[14px] bg-brand px-3 text-sm sm:px-4.5 font-semibold text-on-primary shadow-glow transition-all hover:bg-brand-deep active:scale-[0.97] md:flex-none"
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">add</span>
          Nuevo paciente
        </Link>
      </div>
    </header>
  )
}
