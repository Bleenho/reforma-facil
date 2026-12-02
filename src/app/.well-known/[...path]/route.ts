import { getAuth } from "@/server/auth/auth";

export const dynamic = "force-dynamic";

/**
 * Descoberta OAuth do MCP dos donos, na raiz do site (o cliente MCP procura aqui):
 * - /.well-known/oauth-protected-resource[/api/mcp]   (RFC 9728)
 * - /.well-known/oauth-authorization-server[/api/auth] (RFC 8414)
 * - /.well-known/openid-configuration[/api/auth]
 * Quem responde é o Better Auth (plugins mcp e oauth-provider). Outros caminhos: 404.
 */
const ALLOWED = new Set([
  "oauth-protected-resource",
  "oauth-authorization-server",
  "openid-configuration",
]);

async function handler(request: Request, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params;
  if (!ALLOWED.has(path[0] ?? "")) return new Response("Não encontrado.", { status: 404 });
  return getAuth().handler(request);
}

export { handler as GET };
