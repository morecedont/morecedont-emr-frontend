import { serwist } from "@serwist/next/config"

export default await serwist.withNextConfig(() => ({
  swSrc: "src/app/sw.ts",
  swDest: "public/sw.js",
  // Boilerplate de create-next-app y un zip suelto sin uso en src/ — no
  // tiene sentido gastar cuota de disco de la doctora precacheándolos.
  globIgnores: [
    "public/file.svg",
    "public/globe.svg",
    "public/next.svg",
    "public/vercel.svg",
    "public/window.svg",
    "public/logos/files(1).zip",
  ],
}))
