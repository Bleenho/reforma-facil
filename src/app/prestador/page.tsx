import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app-shell";
import { requireRole } from "@/server/auth/session";
import { countUnread } from "@/server/avisos/avisos";
import { filaDoPrestador, meusPedidosDoPrestador } from "@/server/pedidos/consultas";
import { EM_ANDAMENTO } from "@/server/pedidos/status";

export const metadata: Metadata = { title: "Início | Reforma Rápida Brasil" };

export default async function PrestadorPage() {
  const user = await requireRole("prestador");
  const [fila, meus, avisos] = await Promise.all([
    filaDoPrestador(user),
    meusPedidosDoPrestador(user),
    countUnread(user.id),
  ]);
  const emAndamento = (meus ?? []).filter((p) => EM_ANDAMENTO.includes(p.status)).length;
  const cards = [
    { href: "/prestador/fila", label: "Pedidos abertos", value: fila?.total ?? 0 },
    { href: "/prestador/meus-pedidos", label: "Meus pedidos em andamento", value: emAndamento },
    { href: "/prestador/avisos", label: "Avisos novos", value: avisos },
  ];
  return (
    <>
      <PageHeader title={`Olá, ${user.name}`} description="Área do prestador." />
      <ul className="grid gap-3 sm:grid-cols-3">
        {cards.map((c) => (
          <li key={c.href}>
            <Link href={c.href} className="block panel transition-colors hover:border-primary/50 hover:bg-accent">
              <p className="text-3xl font-bold">{c.value}</p>
              <p className="text-sm text-muted-foreground">{c.label}</p>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
