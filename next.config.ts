import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// Origen del proyecto de Supabase (Storage): imágenes y PDFs con URL firmada, y la
// subida directa con URL firmada desde el navegador.
const supabaseOrigin = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").origin;
  } catch {
    return "";
  }
})();
// La imagen del inicio vive en el bucket público "assets" de producción.
const heroImageOrigin = "https://ecvqhqksfpgsvqknkaks.supabase.co";
const supabase = [...new Set([supabaseOrigin, heroImageOrigin].filter(Boolean))].join(" ");

// Google Analytics (gtag en app/layout.tsx).
const analytics = {
  script: "https://www.googletagmanager.com",
  connect: "https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com",
  img: "https://*.google-analytics.com https://*.googletagmanager.com",
};

// CSP sin nonce: Next mete scripts inline para hidratar, así que script-src necesita
// 'unsafe-inline'. Con nonce habría que renderizar todo dinámico (ver
// node_modules/next/dist/docs/01-app/02-guides/content-security-policy.md). Aun así
// esta política limita a dónde se conecta la página, quién la puede meter en un
// iframe, y bloquea plugins, <base> y formularios hacia otros sitios.
const csp = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""} ${analytics.script}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' https://fonts.gstatic.com",
  `img-src 'self' blob: data: ${supabase} ${analytics.img}`,
  `connect-src 'self' ${supabase} ${analytics.connect}${isDev ? " ws://localhost:* ws://127.0.0.1:*" : ""}`,
  // Vista previa de PDFs (FilePreviewModal) con la URL firmada de Storage.
  `frame-src 'self' ${supabase}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  // Solo https por dos años (el navegador lo ignora en http://localhost).
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  // Nadie puede meter la app en un iframe (clickjacking). frame-ancestors hace lo
  // mismo en navegadores nuevos; este es para los viejos.
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  // A otros sitios solo se manda el dominio, nunca la ruta: /reset-password?token=…
  // o /register/verify?email=… no salen en el Referer.
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  logging: {
    // En desarrollo, Next escribe en la terminal cada Server Action con sus
    // argumentos. signIn, signUp y las de contraseña reciben la contraseña en
    // texto plano: no tiene que quedar en la terminal ni en un log.
    serverFunctions: false,
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
