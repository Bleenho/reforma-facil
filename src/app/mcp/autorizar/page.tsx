import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { AuthCard } from "@/components/auth-card";
import { getSessionUser } from "@/server/auth/session";
import {
  clientNameFor,
  EXPIRED,
  isSignedQueryValid,
  queryFromSearchParams,
} from "@/server/mcp/oauth-flow";
import { McpConsentForm } from "../forms";

export const metadata: Metadata = { title: "Autorizar acesso | De Forma Rápida" };

/** Tela de autorização do MCP. Só dono ativo consegue autorizar. */
export default async function McpAutorizarPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const h = await headers();
  const query = queryFromSearchParams(await searchParams);
  if (!(await isSignedQueryValid(query))) {
    return (
      <AuthCard title="Autorizar acesso">
        <p role="alert" className="text-base">
          {EXPIRED}
        </p>
      </AuthCard>
    );
  }
  const user = await getSessionUser(h);
  if (!user) {
    return (
      <AuthCard title="Autorizar acesso">
        <p role="alert" className="text-base">
          Sua sessão terminou. Volte ao Claude e clique em conectar de novo.
        </p>
      </AuthCard>
    );
  }
  const isDono = user.role === "dono";
  const app = await clientNameFor(query, h);

  return (
    <AuthCard title="Autorizar acesso">
      {isDono ? (
        <div className="grid gap-4 text-base">
          <p>
            <strong>{app}</strong> quer acessar o painel dos donos como <strong>{user.name}</strong>{" "}
            ({user.email}).
          </p>
          <div>
            <p className="font-medium">Vai poder:</p>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
              <li>ver pedidos, painel, prestadores, segmentos e comentários;</li>
              <li>criar e alterar segmentos, subsegmentos e perguntas;</li>
              <li>cadastrar, alterar, desativar prestadores e gerar convites;</li>
              <li>moderar comentários.</li>
            </ul>
          </div>
          <p className="text-sm text-muted-foreground">
            Telefone e e-mail dos clientes não são enviados. Cada ação fica registrada com o seu
            nome. O nome do aplicativo é informado por ele mesmo: só autorize se foi você que pediu
            a conexão.
          </p>
        </div>
      ) : (
        <div className="grid gap-3 text-base">
          <p role="alert">
            Só donos podem conectar o Claude ao painel. Você entrou com outra conta.
          </p>
          <Link
            href={`/mcp/entrar?${query}`}
            className="text-center font-medium underline underline-offset-4"
          >
            Entrar com a conta de dono
          </Link>
        </div>
      )}
      <div className="mt-5">
        <McpConsentForm oauthQuery={query} canAuthorize={isDono} />
      </div>
    </AuthCard>
  );
}
