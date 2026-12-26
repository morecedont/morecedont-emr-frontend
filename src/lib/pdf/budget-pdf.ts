// Presupuesto en PDF (plan de tratamiento de una historia), armado en el navegador.
// jsPDF y su tabla se cargan solo cuando el doctor toca "Descargar presupuesto"
// (import dinámico): no pesan en la página. Usa Helvetica, una fuente estándar de
// PDF que trae tildes, ñ y €, sin wasm ni workers, así que la CSP no cambia.
// Los datos salen de getBudget (lib/actions/budget.ts), que revisa el acceso.

import type { BudgetData } from "@/lib/actions/budget"
import {
  budgetFileName,
  budgetRows,
  budgetTotal,
  budgetValidUntil,
  formatLongDate,
  formatMoney,
  formatMoneyWithCurrency,
} from "@/lib/budget-rules"

// Colores del design system (globals.css) en RGB: jsPDF no lee CSS.
const PRIMARY: [number, number, number] = [34, 75, 221] // --color-primary #224bdd
const ON_SURFACE: [number, number, number] = [23, 28, 35] // --color-on-surface #171c23
const SECONDARY: [number, number, number] = [82, 94, 127] // --color-secondary #525e7f
const SURFACE_LOW: [number, number, number] = [240, 243, 255] // --color-surface-container-low #f0f3ff

const CURRENCY_NAME: Record<string, string> = {
  USD: "dólares (USD)",
  VES: "bolívares (Bs.)",
  EUR: "euros (EUR)",
}

const MARGIN = 18 // mm

/** Arma el PDF y lo descarga con el nombre "presupuesto-<paciente>-<fecha>.pdf". */
export async function downloadBudgetPdf(budget: BudgetData): Promise<void> {
  const doc = await buildBudgetPdf(budget)
  doc.save(budgetFileName(budget.patient.fullName, budget.issuedOn))
}

/** El documento sin descargar (también sirve para revisarlo fuera del navegador). */
export async function buildBudgetPdf(budget: BudgetData) {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")])

  const doc = new jsPDF({ unit: "mm", format: "a4" })
  const pageWidth = doc.internal.pageSize.getWidth()
  const right = pageWidth - MARGIN
  const issued = formatLongDate(budget.issuedOn)
  const validUntil = formatLongDate(budgetValidUntil(budget.issuedOn))

  doc.setProperties({ title: `Presupuesto de ${budget.patient.fullName}`, creator: "Morecedont" })

  // ── Encabezado ────────────────────────────────────────────────────────────────
  let y = MARGIN + 4
  doc.setFont("helvetica", "bold")
  doc.setFontSize(20)
  doc.setTextColor(...PRIMARY)
  doc.text("Presupuesto", MARGIN, y)

  doc.setFont("helvetica", "normal")
  doc.setFontSize(9)
  doc.setTextColor(...SECONDARY)
  doc.text(`Emitido el ${issued}`, right, y - 4, { align: "right" })
  doc.text(`Válido hasta el ${validUntil}`, right, y + 1, { align: "right" })

  y += 6
  doc.setDrawColor(...PRIMARY)
  doc.setLineWidth(0.6)
  doc.line(MARGIN, y, right, y)

  // ── Doctor y clínica (izquierda) · Paciente (derecha) ─────────────────────────
  y += 8
  const colWidth = (right - MARGIN) / 2 - 4
  const leftLines: { text: string; bold?: boolean }[] = [
    { text: budget.doctor.fullName, bold: true },
  ]
  const credential = [
    budget.doctor.licenseNumber ? `Colegiado N.º ${budget.doctor.licenseNumber}` : null,
    budget.doctor.specialty,
  ].filter(Boolean).join(" · ")
  if (credential) leftLines.push({ text: credential })
  const contact = [budget.doctor.phone, budget.doctor.email].filter(Boolean).join(" · ")
  if (contact) leftLines.push({ text: contact })
  if (budget.clinic) {
    leftLines.push({ text: budget.clinic.name, bold: true })
    if (budget.clinic.address) leftLines.push({ text: budget.clinic.address })
    if (budget.clinic.phone) leftLines.push({ text: budget.clinic.phone })
  }

  const rightLines: { text: string; bold?: boolean; label?: boolean }[] = [
    { text: "PACIENTE", label: true },
    { text: budget.patient.fullName, bold: true },
  ]
  if (budget.patient.idNumber) rightLines.push({ text: `Cédula: ${budget.patient.idNumber}` })

  const writeBlock = (lines: { text: string; bold?: boolean; label?: boolean }[], x: number) => {
    let ly = y
    for (const line of lines) {
      doc.setFont("helvetica", line.bold ? "bold" : "normal")
      doc.setFontSize(line.label ? 8 : 10)
      doc.setTextColor(...(line.label || !line.bold ? SECONDARY : ON_SURFACE))
      const wrapped = doc.splitTextToSize(line.text, colWidth) as string[]
      doc.text(wrapped, x, ly)
      ly += wrapped.length * 4.8
    }
    return ly
  }
  const leftEnd = writeBlock(leftLines, MARGIN)
  const rightEnd = writeBlock(rightLines, MARGIN + colWidth + 8)
  y = Math.max(leftEnd, rightEnd) + 4

  // ── Ítems ─────────────────────────────────────────────────────────────────────
  const rows = budgetRows(budget.items)
  const total = budgetTotal(rows)
  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN, right: MARGIN },
    head: [["#", "Tratamiento", `Costo (${budget.currency})`]],
    body: rows.map((r) => [String(r.item_number), r.description, formatMoney(r.cost)]),
    foot: [["", "Total", formatMoneyWithCurrency(total, budget.currency)]],
    showFoot: "lastPage",
    theme: "plain",
    styles: { font: "helvetica", fontSize: 10, textColor: ON_SURFACE, cellPadding: 2.6, overflow: "linebreak" },
    headStyles: { fillColor: PRIMARY, textColor: [255, 255, 255], fontStyle: "bold" },
    footStyles: { fillColor: SURFACE_LOW, textColor: ON_SURFACE, fontStyle: "bold", fontSize: 11 },
    alternateRowStyles: { fillColor: [250, 251, 255] },
    columnStyles: {
      0: { cellWidth: 12, textColor: SECONDARY },
      2: { cellWidth: 40, halign: "right" },
    },
    didParseCell: (data) => {
      if (data.column.index === 2 && data.section !== "body") data.cell.styles.halign = "right"
    },
  })

  // ── Notas ─────────────────────────────────────────────────────────────────────
  // finalY lo agrega jspdf-autotable al documento.
  y = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? y) + 8
  const notes = [
    `Montos en ${CURRENCY_NAME[budget.currency] ?? budget.currency}.`,
    `Este presupuesto vale hasta el ${validUntil}. Los montos pueden cambiar si el plan de tratamiento cambia después de la evaluación clínica.`,
  ]
  doc.setFont("helvetica", "normal")
  doc.setFontSize(9)
  doc.setTextColor(...SECONDARY)
  for (const note of notes) {
    const wrapped = doc.splitTextToSize(note, right - MARGIN) as string[]
    if (y + wrapped.length * 4.5 > doc.internal.pageSize.getHeight() - MARGIN) {
      doc.addPage()
      y = MARGIN
    }
    doc.text(wrapped, MARGIN, y)
    y += wrapped.length * 4.5 + 1.5
  }

  // ── Pie en cada página ────────────────────────────────────────────────────────
  const pages = doc.getNumberOfPages()
  const bottom = doc.internal.pageSize.getHeight() - 10
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i)
    doc.setFontSize(8)
    doc.setTextColor(...SECONDARY)
    doc.text("Hecho con Morecedont", MARGIN, bottom)
    if (pages > 1) doc.text(`Página ${i} de ${pages}`, right, bottom, { align: "right" })
  }

  return doc
}
