type Header = { key: string; value: string };
type HeaderRule = { source: string; headers: Header[] };

/** HSTS: o navegador passa a abrir o site sempre em https (1 ano). Sem subdomínios nem preload. */
export const HSTS: Header = { key: "Strict-Transport-Security", value: "max-age=31536000" };

/**
 * Cabeçalhos de segurança de todas as páginas (usado pelo next.config.ts).
 * O HSTS só vai em produção: em desenvolvimento o site roda em http://localhost.
 */
export function securityHeaders(nodeEnv: string | undefined): HeaderRule[] {
  // Páginas com token no endereço: o token não vai para outros sites pelo Referer.
  const noReferrer = [{ key: "Referrer-Policy", value: "no-referrer" }];
  const base: Header[] = [
    { key: "X-Content-Type-Options", value: "nosniff" },
    { key: "X-Frame-Options", value: "DENY" },
    { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  ];
  if (nodeEnv === "production") base.push(HSTS);
  // A regra mais específica vem por último: ela vence no mesmo cabeçalho.
  return [
    { source: "/:path*", headers: base },
    { source: "/convite/:token*", headers: noReferrer },
    { source: "/redefinir-senha", headers: noReferrer },
    // O navegador sempre confere se o service worker mudou (sem cache velho).
    {
      source: "/sw.js",
      headers: [
        { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
        { key: "Content-Type", value: "application/javascript; charset=utf-8" },
      ],
    },
  ];
}
