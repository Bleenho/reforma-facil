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
import { redirectHost } from "@/server/mcp/redirects";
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
  if (user.role === "dono" && user.mustChangePassword) {
    return (
      <AuthCard title="Autorizar acesso">
        <p role="alert" className="text-base">
          Antes de conectar o Claude, troque a sua senha inicial.{" "}
          <Link href="/trocar-senha" className="underline underline-offset-4">
            Trocar a senha
          </Link>
          . Depois, volte ao Claude e conecte de novo.
        </p>
      </AuthCard>
    );
  }
  const isDono = user.role === "dono";
  const app = await clientNameFor(query, h);
  const destino = redirectHost(new URLSearchParams(query).get("redirect_uri"));

  return (
    <AuthCard title="Autorizar acesso">
      {isDono ? (
        <div className="grid gap-4 text-base">
          <p>
            <strong>{app}</strong> quer acessar o painel dos donos como <strong>{user.name}</strong>{" "}
            ({user.email}).
            {destino ? (
              <>
                {" "}
                O acesso vai para <strong>{destino}</strong>.
              </>
            ) : null}
          </p>
          <div>
            <p className="font-medium">Vai poder:</p>
            <ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">
              <li>
                ver pedidos (com conversa e negociação), painel, prestadores, segmentos e
                comentários;
              </li>
              <li>criar e alterar segmentos, subsegmentos e perguntas;</li>
              <li>cadastrar, alterar, desativar prestadores e gerar convites;</li>
              <li>cancelar pedidos, mandar mensagem nos pedidos e moderar comentários.</li>
            </ul>
          </div>
          <p className="text-sm text-muted-foreground">
            Telefone e e-mail dos clientes não são enviados. Cada ação fica registrada com o seu
            nome. Para desconectar depois: Minha conta, no painel. O nome do aplicativo é informado
            por ele mesmo: só autorize se foi você que pediu a conexão.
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
