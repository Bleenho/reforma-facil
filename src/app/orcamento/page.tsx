import type { Metadata } from "next";
import Link from "next/link";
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
      <header className="flex items-center justify-between border-b px-4 py-3">
        <Link href="/" className="text-lg font-bold">
          Reforma Rápida Brasil
        </Link>
        <Link href="/cliente" className="text-sm font-medium underline underline-offset-4">
          Meus pedidos
        </Link>
      </header>
      <main className="mx-auto grid max-w-lg gap-4 px-4 py-6">
        <Link href="/" className="text-sm underline underline-offset-4">
          ← Trocar o serviço
        </Link>
        <div>
          <p className="text-sm text-muted-foreground">{sub.segmento.nome}</p>
          <h1 className="text-2xl font-bold">Pedido de orçamento: {sub.nome}</h1>
        </div>
        {cidades.length === 0 ? (
          <p className="rounded-md border p-4">
            Ainda não temos prestadores atendendo. Volte em breve!
          </p>
        ) : (
          <OrcamentoForm subsegmentoId={sub.id} perguntas={perguntas} cidades={cidades} />
        )}
        <p className="text-sm text-muted-foreground">
          Sua cidade não está na lista? Ainda não atendemos aí, mas logo chegamos.
        </p>
      </main>
    </div>
  );
}
