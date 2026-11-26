import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/server/auth/session";
import { painelDonos, parsePeriodo } from "@/server/donos/painel";

export const metadata: Metadata = { title: "Início | Donos | Reforma Rápida Brasil" };

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const inputClass = "h-11 rounded-md border border-input bg-transparent px-3 text-base";

export default async function DonosPage({
  searchParams,
}: {
  searchParams: Promise<{ de?: string; ate?: string }>;
}) {
  const user = await requireRole("dono");
  const periodo = parsePeriodo(await searchParams);
  const painel = await painelDonos(periodo.de, periodo.ate);
  const cards = [
    {
      label: "Abertos (ninguém pegou)",
      value: painel.counts.aberto,
      href: "/donos/pedidos?status=aberto",
    },
    {
      label: "Com prestador",
      value: painel.counts.pego + painel.counts.visita_marcada + painel.counts.orcado,
      href: "/donos/pedidos?status=pego",
    },
    {
      label: "Em negociação",
      value: painel.counts.em_negociacao,
      href: "/donos/pedidos?status=em_negociacao",
    },
    { label: "Fechados", value: painel.counts.fechado, href: "/donos/pedidos?status=fechado" },
    {
      label: "Concluídos",
      value: painel.counts.concluido,
      href: "/donos/pedidos?status=concluido",
    },
    {
      label: "Cancelados",
      value: painel.counts.cancelado,
      href: "/donos/pedidos?status=cancelado",
    },
  ];
  return (
    <>
      <PageHeader title={`Olá, ${user.name}`} description={`Números de ${periodo.label}.`} />
      <form method="get" className="mb-6 flex flex-wrap items-end gap-3" aria-label="Período">
        <label className="grid gap-1 text-sm">
          De
          <input type="date" name="de" defaultValue={periodo.deStr} className={inputClass} />
        </label>
        <label className="grid gap-1 text-sm">
          Até
          <input type="date" name="ate" defaultValue={periodo.ateStr} className={inputClass} />
        </label>
        <Button type="submit" variant="outline" className="min-h-11">
          Ver período
        </Button>
      </form>
      <ul className="grid gap-3 sm:grid-cols-3" data-testid="painel">
        {cards.map((c) => (
          <li key={c.label}>
            <Link href={c.href} className="block rounded-lg border p-4 hover:bg-accent">
              <p className="text-3xl font-bold">{c.value}</p>
              <p className="text-sm text-muted-foreground">{c.label}</p>
            </Link>
          </li>
        ))}
      </ul>
      <section className="mt-6 grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border p-4">
          <p className="text-3xl font-bold" data-testid="valor-fechado">
            {brl(painel.valorFechado)}
          </p>
          <p className="text-sm text-muted-foreground">
            Valor dos negócios fechados no período ({painel.negociosFechados})
          </p>
        </div>
        <div className="rounded-lg border p-4">
          <p className="text-3xl font-bold">{brl(painel.comissaoEstimada)}</p>
          <p className="text-sm text-muted-foreground">
            Comissão estimada ({(painel.comissaoPercentual * 100).toLocaleString("pt-BR")}%)
          </p>
        </div>
      </section>
    </>
  );
}
