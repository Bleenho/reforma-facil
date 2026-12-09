import { ChevronRight, ClipboardList, MapPin, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app-shell";
import { EmptyState } from "@/components/empty-state";
import { PedidoStatusBadge } from "@/components/pedido-status";
import { AppSetupCard } from "@/components/pwa/app-setup";
import { SegmentIcon } from "@/components/segment-icon";
import { Button } from "@/components/ui/button";
import { getPushPublicKey } from "@/lib/push";
import { requireCliente } from "@/server/clientes/clientes";
import { listPedidosDoCliente } from "@/server/pedidos/pedidos";

export const metadata: Metadata = { title: "Meus pedidos | De Forma Rápida" };

export default async function ClientePedidosPage() {
  const cliente = await requireCliente();
  const pedidos = await listPedidosDoCliente(cliente.id);
  return (
    <>
      <PageHeader
        title="Meus pedidos"
        description={`Olá, ${cliente.perfil.nome} (${cliente.email}).`}
        action={
          <Button asChild className="min-h-11">
            <Link href="/">
              <Plus aria-hidden />
              Novo pedido
            </Link>
          </Button>
        }
      />
      <AppSetupCard publicKey={getPushPublicKey()} userId={cliente.id} />
      {pedidos.length === 0 ? (
        <EmptyState icon={ClipboardList} title="Você ainda não pediu orçamento.">
          <Link href="/" className="font-medium text-brand underline underline-offset-4">
            Escolha um serviço
          </Link>{" "}
          e receba a resposta de um prestador da sua cidade.
        </EmptyState>
      ) : (
        <ul className="grid gap-3">
          {pedidos.map((p) => (
            <li key={p.id} data-testid="pedido">
              <Link
                href={`/cliente/pedidos/${p.id}`}
                className="flex items-center gap-4 rounded-2xl border bg-card p-4 transition-colors hover:border-primary/50 hover:bg-accent"
              >
                <SegmentIcon slug={p.subsegmento.segmento.slug} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">
                    {p.subsegmento.segmento.nome} › {p.subsegmento.nome}
                  </p>
                  <p className="flex items-center gap-1 truncate text-sm text-muted-foreground">
                    <MapPin className="size-3.5 shrink-0" aria-hidden />
                    {p.bairro}, {p.cidade.nome}/{p.cidade.uf} ·{" "}
                    {p.createdAt.toLocaleDateString("pt-BR")}
                  </p>
                  <PedidoStatusBadge status={p.status} className="mt-2" />
                </div>
                <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
