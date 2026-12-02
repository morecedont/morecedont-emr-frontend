"use client"

import { useMemo } from "react"
import QRCode from "qrcode"

// QR del otpauth:// para escanear con la app de autenticación. Se dibuja como SVG
// con los tokens (sin imagen ni HTML inyectado). El margen blanco de 4 módulos es
// el que piden los lectores de QR.
export default function TotpQrCode({ uri }: { uri: string }) {
  const { size, path } = useMemo(() => {
    const qr = QRCode.create(uri, { errorCorrectionLevel: "M" })
    const n = qr.modules.size
    let d = ""
    for (let row = 0; row < n; row++) {
      for (let col = 0; col < n; col++) {
        if (qr.modules.get(row, col)) d += `M${col + 4},${row + 4}h1v1h-1z`
      }
    }
    return { size: n + 8, path: d }
  }, [uri])

  return (
    <svg
      role="img"
      aria-label="Código QR para agregar Morecedont a tu app de autenticación"
      viewBox={`0 0 ${size} ${size}`}
      shapeRendering="crispEdges"
      className="w-48 h-48 sm:w-52 sm:h-52 rounded-lg"
    >
      <rect width={size} height={size} className="fill-surface-container-lowest" />
      <path d={path} className="fill-on-surface" />
    </svg>
  )
}
