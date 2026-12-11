import path from "node:path";
import type { NextConfig } from "next";

// Un solo export. Antes había además un `module.exports = { allowedDevOrigins }`
// que reemplazaba a este objeto: Next sólo veía `allowedDevOrigins`.
const nextConfig: NextConfig = {
  allowedDevOrigins: ["192.168.88.91"],
  // La imagen de Docker usa el servidor standalone: sólo el código y los
  // módulos que la app usa, sin copiar node_modules entero.
  output: "standalone",
  // La raíz del repo tiene otro package-lock.json: sin esto, Next toma la raíz
  // del monorepo y anida la salida en .next/standalone/sae-frontend/.
  outputFileTracingRoot: path.resolve(),
  turbopack: { root: path.resolve() },
  experimental: {
    agentUpgrade: "security",
  },
};

export default nextConfig;
