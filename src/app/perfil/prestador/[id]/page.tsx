import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ResumoPrestador } from "@/components/avaliacao/resumo-prestador";
import { getPrisma } from "@/lib/db/prisma";
import { getSessionUser, homeFor } from "@/server/auth/session";

export const metadata: Metadata = { title: "Perfil do prestador | Reforma Rápida Brasil" };

/** Perfil do prestador para quem está logado: nome, nota média e comentários visíveis. */
export default async function PerfilPrestadorPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ pagina?: string }>;
}) {
  const user = await getSessionUser();
  const id = Number((await params).id);
  if (!user) redirect(`/cliente/entrar`);
  if (!Number.isSafeInteger(id) || id <= 0) notFound();
  const prestador = await getPrisma().prestador.findUnique({
    where: { id },
    select: {
      id: true,
      user: { select: { name: true } },
      subsegmentos: { select: { subsegmento: { select: { nome: true } } } },
    },
  });
  if (!prestador) notFound();
  const page = Number((await searchParams).pagina ?? "1") || 1;
  return (
    <main className="mx-auto grid max-w-2xl gap-6 px-4 py-6">
      <Link href={homeFor(user)} className="text-sm underline underline-offset-4">
        ← Voltar
      </Link>
      <div>
        <h1 className="text-2xl font-bold">{prestador.user.name}</h1>
        <p className="text-muted-foreground">
          {prestador.subsegmentos.map((s) => s.subsegmento.nome).join(" · ")}
        </p>
      </div>
      <ResumoPrestador
        prestadorId={prestador.id}
        page={page}
        basePath={`/perfil/prestador/${prestador.id}`}
      />
    </main>
  );
}
