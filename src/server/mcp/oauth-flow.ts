import { verifyOAuthQueryParams } from "@better-auth/oauth-provider";
import { getAuth } from "@/server/auth/auth";

/**
 * O fluxo OAuth do MCP manda para /mcp/entrar e /mcp/autorizar uma cópia
 * assinada do pedido de autorização (parâmetros + sig + exp + ba_*). Aqui ficam
 * as checagens que essas telas fazem no servidor.
 */

export const EXPIRED =
  "Este pedido de conexão expirou. Volte ao Claude e clique em conectar de novo.";

/** Texto da query (sem "?"), a partir dos searchParams da página. */
export function queryFromSearchParams(
  params: Record<string, string | string[] | undefined>,
): string {
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (Array.isArray(value)) for (const v of value) q.append(key, v);
    else if (value !== undefined) q.append(key, value);
  }
  return q.toString();
}

/** Assinatura válida e dentro do prazo (10 minutos). */
export async function isSignedQueryValid(query: string): Promise<boolean> {
  if (!query || query.length > 8000) return false;
  const ctx = await getAuth().$context;
  return verifyOAuthQueryParams(query, ctx.secret);
}

/** Parâmetros que só servem para a assinatura; o /oauth2/authorize não precisa deles. */
const SIGNATURE_PARAMS = new Set(["sig", "exp"]);

/**
 * Depois do login, volta ao /oauth2/authorize com o pedido original. Ele confere
 * tudo de novo (cliente, redirect_uri, PKCE) e, com a sessão do dono, segue para
 * a tela de autorização. Tira prompt=login e max_age para não pedir login outra vez.
 */
export function authorizePathAfterLogin(query: string): string {
  const original = new URLSearchParams(query);
  const next = new URLSearchParams();
  for (const [key, value] of original) {
    if (SIGNATURE_PARAMS.has(key) || key.startsWith("ba_") || key === "max_age") continue;
    if (key === "prompt") {
      const rest = value
        .split(" ")
        .filter((p) => p && p !== "login")
        .join(" ");
      if (rest) next.append(key, rest);
      continue;
    }
    next.append(key, value);
  }
  return `/api/auth/oauth2/authorize?${next.toString()}`;
}

/** Nome do aplicativo que pediu acesso (informado por ele mesmo, não verificado). */
export async function clientNameFor(query: string, requestHeaders: Headers): Promise<string> {
  const clientId = new URLSearchParams(query).get("client_id");
  if (!clientId) return "Aplicativo";
  try {
    const client = (await getAuth().api.getOAuthClientPublic({
      query: { client_id: clientId },
      headers: requestHeaders,
    })) as { client_name?: string } | null;
    return client?.client_name?.trim().slice(0, 80) || "Aplicativo";
  } catch {
    return "Aplicativo";
  }
}
