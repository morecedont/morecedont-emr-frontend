import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  logging: {
    // En desarrollo, Next escribe en la terminal cada Server Action con sus
    // argumentos. signIn, signUp y las de contraseña reciben la contraseña en
    // texto plano: no tiene que quedar en la terminal ni en un log.
    serverFunctions: false,
  },
};

export default nextConfig;
