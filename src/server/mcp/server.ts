import { createMcpHandler, McpServer } from "@modelcontextprotocol/server";
import { revalidatePath } from "next/cache";
import { getPrisma } from "@/lib/db/prisma";
import type { SessionUser } from "@/server/auth/session";
import { consumeRateLimit, rateLimitKey } from "@/server/rate-limit";
import { hasMcpConsent } from "./access";
import { DONO_TOOLS, runDonoTool } from "./tools";

/** Limite por dono: chamadas ao MCP por minuto. */
const MCP_MAX_PER_MINUTE = 120;

/** Dono ativo dono do token (claim "sub"). Papel e situação vêm do banco, a cada chamada. */
export async function donoFromClaims(claims: {
  sub?: unknown;
  azp?: unknown;
  client_id?: unknown;
}): Promise<SessionUser | null> {
  if (typeof claims.sub !== "string" || !claims.sub) return null;
  const clientId = typeof claims.azp === "string" ? claims.azp : claims.client_id;
  if (typeof clientId !== "string" || !clientId) return null;
  const user = await getPrisma().user.findUnique({
    where: { id: claims.sub },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      active: true,
      mustChangePassword: true,
    },
  });
  // Troca de senha pendente: primeiro troca no site (como no painel).
  if (!user || !user.active || user.role !== "dono" || user.mustChangePassword) return null;
  // Desconectado em "Minha conta" (ou senha trocada): o token deixa de valer na hora.
  if (!(await hasMcpConsent(user.id, clientId))) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
  };
}

function buildServer(user: SessionUser) {
  const server = new McpServer({ name: "de-forma-rapida-donos", version: "1.0.0" });
  for (const def of DONO_TOOLS) {
    server.registerTool(
      def.name,
      {
        title: def.title,
        description: def.description,
        inputSchema: def.input,
        annotations: {
          title: def.title,
          readOnlyHint: !def.write,
          destructiveHint: def.write ? Boolean(def.destructive) : false,
          openWorldHint: false,
        },
      },
      async (args: unknown) => {
        const out = await runDonoTool(def.name, args, user);
        if (out.ok && def.write) {
          try {
            revalidatePath("/", "layout");
          } catch {
            // fora de uma requisição do Next (testes): nada a revalidar
          }
        }
        return out.ok
          ? { content: [{ type: "text" as const, text: JSON.stringify(out.data) }] }
          : { content: [{ type: "text" as const, text: out.error }], isError: true };
      },
    );
  }
  return server;
}

function jsonRpcError(status: number, message: string) {
  return Response.json({ jsonrpc: "2.0", error: { code: -32001, message }, id: null }, { status });
}

/** Atende uma chamada MCP já com o token verificado (assinatura, emissor, público, validade). */
export async function handleMcpRequest(
  request: Request,
  claims: { sub?: unknown; azp?: unknown; client_id?: unknown },
) {
  const user = await donoFromClaims(claims);
  if (!user) return jsonRpcError(403, "Acesso só para donos ativos.");
  if (!(await consumeRateLimit(rateLimitKey("mcp", user.id), MCP_MAX_PER_MINUTE, 60_000))) {
    return jsonRpcError(429, "Muitas chamadas seguidas. Espere um minuto.");
  }
  const handler = createMcpHandler(() => buildServer(user), {
    onerror: (error) => console.error("[mcp]", error.message),
  });
  return handler.fetch(request);
}
