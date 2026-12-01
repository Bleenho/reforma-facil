import { AvaliacaoPedido } from "@/components/avaliacao/avaliacao-pedido";
import { Negociacao } from "@/components/negociacao/negociacao";
import { requireRole } from "@/server/auth/session";

/** Visita, orçamentos, negociação e fechamento na visão dos donos (só leitura). */
export async function PedidoExtrasDonos({ pedidoId }: { pedidoId: number }) {
  const user = await requireRole("dono");
  return (
    <>
      <Negociacao user={user} pedidoId={pedidoId} />
      <AvaliacaoPedido user={user} pedidoId={pedidoId} />
    </>
  );
}
