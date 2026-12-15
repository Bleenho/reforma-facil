import type { Metadata } from "next";
import { ArrowLeft, MapPinOff } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/empty-state";
import { SegmentIcon } from "@/components/segment-icon";
import { SiteHeader } from "@/components/site-header";
import { Button } from "@/components/ui/button";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { ConfirmarEmailBanner } from "@/components/confirmar-email-banner";
import { precisaConfirmarEmail } from "@/server/auth/email-confirmation";
import { getSessionUser } from "@/server/auth/session";
import { findActiveSubsegmentoBySlug, listActivePerguntas } from "@/server/catalog/catalog";
import { requireCliente } from "@/server/clientes/clientes";
import { findRascunho, listFotosRascunho, RASCUNHO_COOKIE } from "@/server/pedidos/rascunhos";
import { listCidadesAtendidas } from "@/server/prestadores/prestadores";
import { OrcamentoForm } from "./orcamento-form";

export const metadata: Metadata = { title: "Pedir orçamento | De Forma Rápida" };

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

  // Sem login o formulário abre normalmente (a conta é criada na última etapa).
  // Dono e prestador não pedem orçamento. Cliente logado sem cadastro: cadastro e volta.
  const user = await getSessionUser();
  if (user && user.role !== "cliente") redirect("/acesso-negado");
  const cliente = user ? await requireCliente(here) : null;
  const confirmar = cliente ? await precisaConfirmarEmail(cliente.id) : false;

  const token = (await cookies()).get(RASCUNHO_COOKIE)?.value ?? null;
  const rascunho = await findRascunho(token);
  const [perguntas, cidades, fotos] = await Promise.all([
    listActivePerguntas(sub.id),
    listCidadesAtendidas(),
    rascunho ? listFotosRascunho(rascunho.id) : Promise.resolve([]),
  ]);

  return (
    <div className="min-h-dvh">
      <SiteHeader>
        <Button asChild size="sm" variant="outline" className="h-11 rounded-full px-3 sm:px-4">
          <Link href={cliente ? "/cliente" : `/cliente/entrar?next=${encodeURIComponent(here)}`}>
            {cliente ? "Meus pedidos" : "Entrar"}
          </Link>
        </Button>
      </SiteHeader>
      <main className="mx-auto grid max-w-2xl grid-cols-1 gap-5 px-4 pt-5 pb-6">
        {cliente && confirmar ? <ConfirmarEmailBanner email={cliente.email} /> : null}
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
          <OrcamentoForm
            subsegmentoId={sub.id}
            perguntas={perguntas}
            cidades={cidades}
            logado={Boolean(cliente)}
            voltarPara={here}
            fotosIniciais={fotos.map((f) => f.id)}
          />
        )}
        <p className="text-center text-sm text-muted-foreground">
          Sua cidade não está na lista? Ainda não atendemos aí, mas logo chegamos.
        </p>
      </main>
    </div>
  );
}
