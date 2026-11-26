import type { Metadata } from "next";
import { PageHeader } from "@/components/app-shell";
import { FilaCard } from "@/components/fila-card";
import { requireRole } from "@/server/auth/session";
import { meusPedidosDoPrestador } from "@/server/pedidos/consultas";

export const metadata: Metadata = { title: "Meus pedidos | Reforma Rápida Brasil" };

export default async function MeusPedidosPage() {
  const user = await requireRole("prestador");
  const pedidos = await meusPedidosDoPrestador(user);
  if (!pedidos) return <p>Seu cadastro de prestador não está ativo.</p>;
  return (
    <>
      <PageHeader title="Meus pedidos" description="Pedidos que você pegou." />
      {pedidos.length === 0 ? (
        <p className="rounded-lg border p-4">Você ainda não pegou nenhum pedido.</p>
      ) : (
        <ul className="grid gap-3">
          {pedidos.map((item) => (
            <li key={item.id}>
              <FilaCard item={item} showStatus />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
