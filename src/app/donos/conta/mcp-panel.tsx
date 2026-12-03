import { ActionForm } from "@/components/action-form";
import { getServerEnv } from "@/lib/env";
import { mcpResourceUrl } from "@/server/auth/auth";
import { listMcpConnections } from "@/server/mcp/access";
import { desconectarClaudeAction } from "./actions";

/** "Claude conectado": aplicativos que o dono autorizou pelo MCP, com botão para desconectar. */
export async function McpPanel({ userId }: { userId: string }) {
  const conexoes = await listMcpConnections(userId);
  const env = getServerEnv();
  const endereco = mcpResourceUrl(env.BETTER_AUTH_URL ?? env.APP_URL);
  return (
    <section className="panel grid gap-3">
      <h2 className="text-lg font-bold">Claude conectado</h2>
      {conexoes.length === 0 ? (
        <p className="text-muted-foreground">
          Nenhum aplicativo conectado. Para usar o painel pelo Claude: no claude.ai, abra
          Configurações → Conectores → Adicionar conector personalizado e cole o endereço{" "}
          <span className="break-all font-mono text-foreground">{endereco}</span>. No ChatGPT, use o
          mesmo endereço em Aplicativos e conectores (modo desenvolvedor).
        </p>
      ) : (
        <>
          <ul className="grid gap-1" data-testid="conexoes-mcp">
            {conexoes.map((c, i) => (
              <li key={i}>
                <span className="font-medium">{c.nome}</span>{" "}
                <span className="text-sm text-muted-foreground">
                  desde {c.desde ? c.desde.toLocaleDateString("pt-BR") : "-"}
                </span>
              </li>
            ))}
          </ul>
          <ActionForm
            action={desconectarClaudeAction}
            submitLabel="Desconectar o Claude"
            pendingLabel="Desconectando..."
            buttonVariant="destructive"
            confirmMessage="Desconectar o Claude? Ele perde o acesso na hora; para usar de novo, conecte outra vez."
            successMessage="Desconectado."
          />
        </>
      )}
    </section>
  );
}
