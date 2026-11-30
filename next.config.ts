import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  experimental: {
    // fotos de produtos (ja chegam reduzidas pelo navegador; margem para fotos grandes)
    serverActions: { bodySizeLimit: "4mb" },
    // guarda no aparelho as telas ja abertas por 30s: voltar para uma aba fica instantaneo.
    // Telas com dado critico (horarios, estoque, pedidos) exportam unstable_dynamicStaleTime = 0
    // e sempre buscam de novo. Qualquer alteracao (clearSavedScreens) e o "Sair" (recarga
    // completa da pagina) apagam o que estava guardado, entao nada passa de uma conta para outra.
    staleTimes: { dynamic: 30 },
  },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
