import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  async headers() {
    // Páginas com token no endereço: o token não vai para outros sites pelo Referer.
    const noReferrer = [{ key: "Referrer-Policy", value: "no-referrer" }];
    // A regra mais específica vem por último: ela vence no mesmo cabeçalho.
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
      },
      { source: "/convite/:token*", headers: noReferrer },
      { source: "/redefinir-senha", headers: noReferrer },
    ];
  },
};

export default nextConfig;
