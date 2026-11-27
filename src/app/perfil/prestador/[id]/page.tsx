import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { ResumoPrestador } from "@/components/avaliacao/resumo-prestador";
import { BackLink } from "@/components/back-link";
import { SiteHeader } from "@/components/site-header";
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
    <div className="min-h-dvh">
      <SiteHeader />
      <main className="mx-auto grid max-w-2xl grid-cols-1 gap-6 px-4 py-6">
        <BackLink href={homeFor(user)}>Voltar</BackLink>
        <div className="flex items-center gap-4">
          <span
            className="flex size-16 shrink-0 items-center justify-center rounded-full bg-primary/15 font-display text-2xl font-extrabold text-brand"
            aria-hidden
          >
            {prestador.user.name.trim().charAt(0).toUpperCase()}
          </span>
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold">{prestador.user.name}</h1>
            <p className="text-muted-foreground">
              {prestador.subsegmentos.map((s) => s.subsegmento.nome).join(" · ")}
            </p>
          </div>
        </div>
        <ResumoPrestador
          prestadorId={prestador.id}
          page={page}
          basePath={`/perfil/prestador/${prestador.id}`}
        />
      </main>
    </div>
  );
}
