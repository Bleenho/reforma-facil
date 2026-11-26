import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/app-shell";
import { Button } from "@/components/ui/button";
import { requireCliente } from "@/server/clientes/clientes";
import { STATUS_LABEL } from "@/server/pedidos/labels";
import { listPedidosDoCliente } from "@/server/pedidos/pedidos";

export const metadata: Metadata = { title: "Meus pedidos | Reforma Rápida Brasil" };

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
            <Link href="/">Novo pedido</Link>
          </Button>
        }
      />
      {pedidos.length === 0 ? (
        <p>
          Você ainda não pediu orçamento.{" "}
          <Link href="/" className="underline underline-offset-4">
            Escolha um serviço
          </Link>
          .
        </p>
      ) : (
        <ul className="grid gap-3">
          {pedidos.map((p) => (
            <li key={p.id} data-testid="pedido">
              <Link
                href={`/cliente/pedidos/${p.id}`}
                className="block rounded-lg border p-4 hover:bg-accent"
              >
                <p className="font-semibold">
                  {p.subsegmento.segmento.nome} › {p.subsegmento.nome}
                </p>
                <p className="text-sm text-muted-foreground">
                  {p.bairro}, {p.cidade.nome}/{p.cidade.uf} ·{" "}
                  {p.createdAt.toLocaleDateString("pt-BR")}
                </p>
                <p className="mt-1 text-sm font-medium">{STATUS_LABEL[p.status]}</p>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
