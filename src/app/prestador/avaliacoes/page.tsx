import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app-shell";
import { ResumoPrestador } from "@/components/avaliacao/resumo-prestador";
import { requireRole } from "@/server/auth/session";
import { prestadorIdOf } from "@/server/pedidos/acesso";

export const metadata: Metadata = { title: "Minhas avaliações | Reforma Rápida Brasil" };

export default async function PrestadorAvaliacoesPage({
  searchParams,
}: {
  searchParams: Promise<{ pagina?: string }>;
}) {
  const user = await requireRole("prestador");
  const prestadorId = await prestadorIdOf(user);
  if (!prestadorId) return <p>Seu cadastro de prestador não está ativo.</p>;
  const page = Number((await searchParams).pagina ?? "1") || 1;
  return (
    <>
      <PageHeader
        title="Minhas avaliações"
        description="Para responder um comentário, abra o pedido em Meus pedidos."
      />
      <ResumoPrestador prestadorId={prestadorId} page={page} basePath="/prestador/avaliacoes" />
      <Link
        href={`/perfil/prestador/${prestadorId}`}
        className="mt-4 inline-block text-sm font-semibold text-brand underline-offset-4 hover:underline"
      >
        Ver meu perfil como os clientes veem
      </Link>
    </>
  );
}
