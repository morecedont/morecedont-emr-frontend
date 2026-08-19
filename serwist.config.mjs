import { serwist } from "@serwist/next/config"

export default await serwist.withNextConfig(() => ({
  swSrc: "src/app/sw.ts",
  swDest: "public/sw.js",
}))
