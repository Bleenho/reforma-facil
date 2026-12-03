import { requireMcpAuth } from "@better-auth/mcp";
import { getServerEnv } from "@/lib/env";
import { getAuth, mcpResourceUrl } from "@/server/auth/auth";
import { handleMcpRequest } from "@/server/mcp/server";

export const dynamic = "force-dynamic";

/**
 * MCP dos donos. requireMcpAuth confere o token OAuth (assinatura, emissor, que
 * foi emitido para este endereço e validade) e responde 401 com o caminho do
 * login quando falta. handleMcpRequest confere que é um dono ativo.
 */
function protectedHandler() {
  const env = getServerEnv();
  const resource = mcpResourceUrl(env.BETTER_AUTH_URL ?? env.APP_URL);
  return requireMcpAuth(getAuth(), (request, claims) => handleMcpRequest(request, claims), {
    resource,
  });
}

let handler: ReturnType<typeof protectedHandler> | undefined;

export async function POST(request: Request) {
  handler ??= protectedHandler();
  return handler(request);
}

export async function GET() {
  return new Response("Método não permitido.", { status: 405, headers: { Allow: "POST" } });
}

export const DELETE = GET;
