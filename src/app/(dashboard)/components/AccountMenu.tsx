"use client"

import Link from "next/link"
import { useEffect, useId, useRef, useState } from "react"
import { useFormStatus } from "react-dom"
import { signOut } from "@/lib/actions/auth"

function LogoutSubmitButton() {
  const { pending } = useFormStatus()
  return (
    <button
      type="submit"
      disabled={pending}
      className="flex h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-semibold text-error transition-colors hover:bg-error/10 disabled:opacity-60"
    >
      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">logout</span>
      {pending ? "Cerrando sesión…" : "Cerrar sesión"}
    </button>
  )
}

export function initials(name: string): string {
  return name
    .split(" ")
    .filter(Boolean)
    .map((n) => n[0])
    .slice(0, 2)
    .join("")
    .toUpperCase()
}

interface AccountMenuProps {
  doctorName: string
  doctorRole: string | null
  /**
   * "sidebar": el pie del menú lateral (avatar, nombre y especialidad; angosto, solo el avatar).
   * "avatar": solo el avatar, en la barra de celular.
   */
  variant: "sidebar" | "avatar"
  /** Menú lateral angosto: solo el avatar. */
  mini?: boolean
}

// Menú de la cuenta: Mi perfil y Cerrar sesión. Escape o tocar afuera lo cierran y
// el foco vuelve al botón que lo abrió.
export default function AccountMenu({ doctorName, doctorRole, variant, mini = false }: AccountMenuProps) {
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuId = useId()

  useEffect(() => {
    if (!open) return
    function onDown(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) setOpen(false)
    }
    function onKey(e: KeyboardEvent) {
      if (e.key !== "Escape") return
      e.stopPropagation()
      setOpen(false)
      triggerRef.current?.focus()
    }
    document.addEventListener("mousedown", onDown)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("mousedown", onDown)
      document.removeEventListener("keydown", onKey)
    }
  }, [open])

  const role = doctorRole ?? "Doctor"
  const showText = variant === "sidebar" && !mini
  const placement = variant === "sidebar" ? "bottom-full left-0 mb-2" : "top-full right-0 mt-2"

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={triggerRef}
        type="button"
        aria-label="Menú de tu cuenta"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        onClick={() => setOpen((o) => !o)}
        className={
          variant === "sidebar"
            ? `flex w-full items-center gap-3 rounded-xl p-1.5 text-left transition-colors hover:bg-navy-raised ${mini ? "justify-center" : ""}`
            : "flex h-11 w-11 items-center justify-center rounded-full"
        }
      >
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-bold text-on-primary ring-2 ring-brand-soft/60">
          {initials(doctorName)}
        </span>
        {showText ? (
          <>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-on-primary">{doctorName}</span>
              <span className="block truncate text-xs text-navy-text-soft">{role}</span>
            </span>
            <span className="material-symbols-outlined shrink-0 text-[20px] text-navy-text-soft" aria-hidden="true">
              more_horiz
            </span>
          </>
        ) : null}
      </button>

      {open ? (
        <div
          id={menuId}
          role="menu"
          aria-label="Menú de tu cuenta"
          className={`absolute z-50 min-w-56 rounded-xl bg-surface-container-lowest p-1 shadow-xl shadow-secondary/15 ring-1 ring-outline-variant/20 ${placement}`}
        >
          <div className="px-3 py-2">
            <p className="text-sm font-bold text-on-surface">{doctorName}</p>
            <p className="text-xs text-secondary">{role}</p>
          </div>
          <Link
            href="/perfil"
            role="menuitem"
            onClick={() => setOpen(false)}
            className="flex h-11 w-full items-center gap-2 rounded-lg px-3 text-left text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container-low"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">account_circle</span>
            Mi perfil
          </Link>
          <form action={signOut}>
            <LogoutSubmitButton />
          </form>
        </div>
      ) : null}
    </div>
  )
}
