import {
  CircleCheckBig,
  CircleDollarSign,
  CircleSlash,
  Handshake,
  Inbox,
  MessagesSquare,
  Percent,
  UserCheck,
} from "lucide-react";
import type { Metadata } from "next";
import { StatCard } from "@/components/stat-card";
import { PageHeader } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { requireRole } from "@/server/auth/session";
import { painelDonos, parsePeriodo } from "@/server/donos/painel";

export const metadata: Metadata = { title: "Início | Donos | Reforma Rápida Brasil" };

const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
const inputClass =
  "h-11 rounded-lg border border-input bg-card px-3 text-base outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50";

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
      icon: Inbox,
      tone: "var(--info)",
    },
    {
      label: "Com prestador",
      value: painel.counts.pego + painel.counts.visita_marcada + painel.counts.orcado,
      href: "/donos/pedidos?status=pego",
      icon: UserCheck,
      tone: "var(--brand)",
    },
    {
      label: "Em negociação",
      value: painel.counts.em_negociacao,
      href: "/donos/pedidos?status=em_negociacao",
      icon: MessagesSquare,
      tone: "var(--warning)",
    },
    {
      label: "Fechados",
      value: painel.counts.fechado,
      href: "/donos/pedidos?status=fechado",
      icon: Handshake,
      tone: "var(--success)",
    },
    {
      label: "Concluídos",
      value: painel.counts.concluido,
      href: "/donos/pedidos?status=concluido",
      icon: CircleCheckBig,
      tone: "var(--success)",
    },
    {
      label: "Cancelados",
      value: painel.counts.cancelado,
      href: "/donos/pedidos?status=cancelado",
      icon: CircleSlash,
      tone: "var(--muted-foreground)",
    },
  ];
  return (
    <>
      <PageHeader title={`Olá, ${user.name}`} description={`Números de ${periodo.label}.`} />
      <form method="get" className="panel mb-6 flex flex-wrap items-end gap-3" aria-label="Período">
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
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-3" data-testid="painel">
        {cards.map((c) => (
          <li key={c.label}>
            <StatCard icon={c.icon} tone={c.tone} href={c.href} value={c.value} label={c.label} />
          </li>
        ))}
      </ul>
      <section className="mt-6 grid gap-3 sm:grid-cols-2">
        <div
          className="panel card-tone"
          style={{ "--tone": "var(--success)" } as React.CSSProperties}
        >
          <CircleDollarSign className="size-6 text-success" aria-hidden />
          <p className="mt-3 font-display text-3xl font-extrabold" data-testid="valor-fechado">
            {brl(painel.valorFechado)}
          </p>
          <p className="text-sm text-muted-foreground">
            Valor dos negócios fechados no período ({painel.negociosFechados})
          </p>
        </div>
        <div className="panel card-tone">
          <Percent className="size-6 text-brand" aria-hidden />
          <p className="mt-3 font-display text-3xl font-extrabold">
            {brl(painel.comissaoEstimada)}
          </p>
          <p className="text-sm text-muted-foreground">
            Comissão estimada ({(painel.comissaoPercentual * 100).toLocaleString("pt-BR")}%)
          </p>
        </div>
      </section>
    </>
  );
}
