import type { Metadata } from "next"
import { Inter, Manrope } from "next/font/google"
import Script from "next/script"
import { SerwistProvider } from "@serwist/next/react"
import "./globals.css"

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
      className={`${inter.variable} ${manrope.variable} h-full antialiased scroll-smooth`}
    >
      <head>
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@20..48,100..700,0..1,-50..200&display=swap"
        />
      </head>
      <body className="min-h-full flex flex-col font-body text-on-surface bg-background">
        <SerwistProvider swUrl="/sw.js">{children}</SerwistProvider>
        <Script
          src="https://www.googletagmanager.com/gtag/js?id=G-7F59XEEHLN"
          strategy="afterInteractive"
        />
        <Script id="gtag-init" strategy="afterInteractive">{`
          window.dataLayer = window.dataLayer || [];
          function gtag(){dataLayer.push(arguments);}
          gtag('js', new Date());
          gtag('config', 'G-7F59XEEHLN');
        `}</Script>
      </body>
    </html>
  )
}
