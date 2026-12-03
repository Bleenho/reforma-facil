import { createHash, randomBytes } from "node:crypto";
import { getPrisma } from "@/lib/db/prisma";
import { getAuth } from "@/server/auth/auth";
import { resetDatabase } from "./db";

// Ajudantes do fluxo OAuth do MCP nos testes (Better Auth de verdade, banco de teste).

export const ORIGIN = "http://localhost:3000";
export const AUTH = `${ORIGIN}/api/auth`;
export const RESOURCE = `${ORIGIN}/api/mcp`;
export const REDIRECT = "http://127.0.0.1:9999/cb";

/**
 * Limpa o banco mantendo o que o Better Auth guarda uma vez por processo: a chave
 * que assina os tokens (fica em memória também) e o recurso /api/mcp.
 */
export async function resetWithMcpResource() {
  const keys = await getPrisma().jwks.findMany();
  await resetDatabase();
  if (keys.length > 0) await getPrisma().jwks.createMany({ data: keys });
  const now = new Date();
  await getPrisma().oauthResource.create({
    data: {
      id: crypto.randomUUID(),
      identifier: RESOURCE,
      name: RESOURCE,
      createdAt: now,
      updatedAt: now,
    },
  });
}

export const cookieFrom = (res: Response) =>
  (res.headers.getSetCookie?.() ?? [res.headers.get("set-cookie") ?? ""])
    .map((c) => c.split(";")[0])
    .join("; ");

/** Cliente MCP registrado sozinho (registro dinâmico), como o claude.ai faz. */
export async function registerClient(redirectUri = REDIRECT) {
  const res = await getAuth().handler(
    new Request(`${AUTH}/oauth2/register`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: ORIGIN },
      body: JSON.stringify({
        client_name: "Teste",
        redirect_uris: [redirectUri],
        token_endpoint_auth_method: "none",
        grant_types: ["authorization_code", "refresh_token"],
        response_types: ["code"],
      }),
    }),
  );
  if (res.status >= 300) throw new Error(`registro falhou: ${res.status}`);
  return ((await res.json()) as { client_id: string }).client_id;
}

/** Sessão do navegador (cookie), como depois do login da tela. */
export async function sessionCookie(email: string, password: string) {
  const res = await getAuth().api.signInEmail({
    body: { email, password, rememberMe: true },
    asResponse: true,
  });
  return cookieFrom(res);
}

/** Começa a autorização. Devolve para onde o /oauth2/authorize mandou. */
export async function startAuthorize(cookie?: string, redirectUri = REDIRECT) {
  const clientId = await registerClient(redirectUri);
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const q = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirectUri,
    code_challenge: challenge,
    code_challenge_method: "S256",
    state: "s1",
    scope: "openid profile email offline_access",
    resource: RESOURCE,
  });
  const res = await getAuth().handler(
    new Request(`${AUTH}/oauth2/authorize?${q}`, { headers: cookie ? { cookie } : {} }),
  );
  const next = new URL(res.headers.get("location") ?? "", ORIGIN);
  return { clientId, verifier, next, signedQuery: next.search.slice(1) };
}

/** Troca o código por token de acesso. */
export async function exchangeCode(code: string, clientId: string, verifier: string) {
  const res = await getAuth().handler(
    new Request(`${AUTH}/oauth2/token`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", origin: ORIGIN },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: REDIRECT,
        client_id: clientId,
        code_verifier: verifier,
        resource: RESOURCE,
      }),
    }),
  );
  const body = (await res.json()) as { access_token?: string };
  if (!body.access_token) throw new Error(`token falhou: ${res.status}`);
  return body.access_token;
}

/** Fluxo completo com a sessão dada: autoriza e devolve o token. */
export async function getMcpToken(cookie: string) {
  const { clientId, verifier, next, signedQuery } = await startAuthorize(cookie);
  if (next.pathname !== "/mcp/autorizar") throw new Error(`esperava a tela de autorizar: ${next}`);
  const consent = (await getAuth().api.oauth2Consent({
    body: { accept: true, oauth_query: signedQuery },
    headers: new Headers({ cookie }),
  })) as { url: string };
  const code = new URL(consent.url).searchParams.get("code");
  if (!code) throw new Error("sem código");
  return exchangeCode(code, clientId, verifier);
}
