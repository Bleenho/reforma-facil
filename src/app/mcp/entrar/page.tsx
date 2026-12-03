import type { Metadata } from "next";
import { AuthCard } from "@/components/auth-card";
import { EXPIRED, isSignedQueryValid, queryFromSearchParams } from "@/server/mcp/oauth-flow";
import { McpLoginForm } from "../forms";

export const metadata: Metadata = { title: "Conectar ao Claude | De Forma Rápida" };

/** Login do MCP dos donos. Chega aqui pelo fluxo OAuth (pedido assinado na URL). */
export default async function McpEntrarPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const query = queryFromSearchParams(await searchParams);
  if (!(await isSignedQueryValid(query))) {
    return (
      <AuthCard title="Conectar ao Claude">
        <p role="alert" className="text-base">
          {EXPIRED}
        </p>
      </AuthCard>
    );
  }
  return (
    <AuthCard
      title="Conectar ao Claude"
      description="Só para donos. Entre com o seu e-mail e senha do painel."
    >
      <McpLoginForm oauthQuery={query} />
    </AuthCard>
  );
}
