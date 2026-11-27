import type { Metadata } from "next";
import { ArrowLeft, MapPinOff } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { SegmentIcon } from "@/components/segment-icon";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { notFound, redirect } from "next/navigation";
import { getSessionUser } from "@/server/auth/session";
import { findActiveSubsegmentoBySlug, listActivePerguntas } from "@/server/catalog/catalog";
import { requireCliente } from "@/server/clientes/clientes";
import { listCidadesAtendidas } from "@/server/prestadores/prestadores";
import { OrcamentoForm } from "./orcamento-form";

export const metadata: Metadata = { title: "Pedir orçamento | Reforma Rápida Brasil" };

export default async function OrcamentoPage({
  searchParams,
}: {
  searchParams: Promise<{ segmento?: string; subsegmento?: string }>;
}) {
  const params = await searchParams;
  const segmento = typeof params.segmento === "string" ? params.segmento.slice(0, 80) : "";
  const subsegmento = typeof params.subsegmento === "string" ? params.subsegmento.slice(0, 80) : "";
  const here = `/orcamento?segmento=${encodeURIComponent(segmento)}&subsegmento=${encodeURIComponent(subsegmento)}`;

  const sub = await findActiveSubsegmentoBySlug(segmento, subsegmento);
  if (!sub) notFound();

  // Sem login: entra e volta para cá. Com login de cliente sem cadastro: cadastro e volta.
  if (!(await getSessionUser())) redirect(`/cliente/entrar?next=${encodeURIComponent(here)}`);
  await requireCliente(here);

  const [perguntas, cidades] = await Promise.all([
    listActivePerguntas(sub.id),
    listCidadesAtendidas(),
  ]);

  return (
    <div className="min-h-dvh">
      <SiteHeader>
        <Button asChild size="sm" variant="outline" className="h-10 rounded-full px-4">
          <Link href="/cliente">Meus pedidos</Link>
        </Button>
      </SiteHeader>
      <main className="mx-auto grid max-w-2xl grid-cols-1 gap-5 px-4 pt-5 pb-6">
        <Link
          href="/"
          className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Trocar o serviço
        </Link>
        <div className="flex items-center gap-4">
          <SegmentIcon slug={sub.segmento.slug} size="lg" />
          <div className="min-w-0">
            <p className="text-sm font-medium text-muted-foreground">{sub.segmento.nome}</p>
            <h1 className="text-2xl font-extrabold">Pedido de orçamento: {sub.nome}</h1>
          </div>
        </div>
        {cidades.length === 0 ? (
          <EmptyState
            icon={MapPinOff}
            title="Ainda não temos prestadores atendendo. Volte em breve!"
          />
        ) : (
          <OrcamentoForm subsegmentoId={sub.id} perguntas={perguntas} cidades={cidades} />
        )}
        <p className="text-center text-sm text-muted-foreground">
          Sua cidade não está na lista? Ainda não atendemos aí, mas logo chegamos.
        </p>
      </main>
    </div>
  );
}
