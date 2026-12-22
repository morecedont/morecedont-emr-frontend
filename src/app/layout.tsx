import type { Metadata } from "next"
import { Inter, Manrope, Plus_Jakarta_Sans } from "next/font/google"
import "./globals.css"

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["700", "800"],
})

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600"],
})

const manrope = Manrope({
  variable: "--font-manrope",
  subsets: ["latin"],
  weight: ["700", "800"],
})

export const metadata: Metadata = {
  title: "Morecedont — Clinical Curator",
  description: "Plataforma de historias clínicas odontológicas",
  icons: {
    icon: "/morecedont-logo.svg",
    shortcut: "/morecedont-logo.svg",
    apple: "/morecedont-logo.svg",
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html
      lang="es"
      className={`${inter.variable} ${manrope.variable} ${jakarta.variable} h-full antialiased scroll-smooth`}
    >
      <head>
        {/* display=block: mientras la fuente de íconos carga no se muestra su nombre
            ("mail", "lock"…) como texto. El tamaño fijo está en globals.css.
            La regla de ESLint piensa en fuentes de texto; en una de íconos, block es lo indicado. */}
        {/* eslint-disable-next-line @next/next/google-font-display */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&display=block"
        />
      </head>
      <body className="min-h-full flex flex-col font-body text-on-surface bg-background">
        {children}
      </body>
    </html>
  )
}
