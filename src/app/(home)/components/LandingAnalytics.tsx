import Script from "next/script"

// Google Analytics SOLO en la landing (/). gtag manda a Google la URL completa de
// cada página, y en el resto de la app esa URL lleva datos que no pueden salir:
// ids de pacientes, el token de /reset-password o el correo de /register/verify.
//
// Por eso los links de la landing hacia la app (/login, /register, /dashboard) son
// <a> y no <Link>: con <Link> la navegación es del lado del cliente, gtag sigue
// cargado y registra las páginas siguientes. Con <a> se carga una página nueva,
// sin Analytics. No cambiarlos a <Link>.
const MEASUREMENT_ID = "G-7F59XEEHLN"

export default function LandingAnalytics() {
  return (
    <>
      <Script
        src={`https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`}
        strategy="afterInteractive"
      />
      <Script id="gtag-init" strategy="afterInteractive">{`
        window.dataLayer = window.dataLayer || [];
        function gtag(){dataLayer.push(arguments);}
        gtag('js', new Date());
        gtag('config', '${MEASUREMENT_ID}');
      `}</Script>
    </>
  )
}
