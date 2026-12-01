import type { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db/prisma";
import type { SessionUser } from "@/server/auth/session";

/** Quem é quem no pedido, a partir da sessão (nunca do formulário). */
export async function pedidoContexto(user: SessionUser, pedidoId: number) {
  const pedido = await getPrisma().pedidoOrcamento.findUnique({
    where: { id: pedidoId },
    select: {
      id: true,
      status: true,
      clienteId: true,
      prestadorId: true,
      subsegmento: { select: { nome: true } },
      prestador: { select: { userId: true, user: { select: { name: true } } } },
    },
  });
  if (!pedido) return null;
  const isCliente = user.role === "cliente" && pedido.clienteId === user.id;
  const isPrestador = user.role === "prestador" && pedido.prestador?.userId === user.id;
  return { pedido, isCliente, isPrestador, isDono: user.role === "dono" };
}

/**
 * Trava a linha do pedido até o fim da transação e devolve status e prestador
 * atuais. Ações concorrentes no mesmo pedido esperam uma pela outra.
 */
export async function lockPedido(tx: Prisma.TransactionClient, pedidoId: number) {
  const rows = await tx.$queryRaw<{ status: string; prestador_id: number | null }[]>`
    SELECT "status"::text AS "status", "prestador_id" FROM "reforma_facil"."pedido_orcamento"
    WHERE "id" = ${pedidoId} FOR UPDATE
  `;
  const row = rows[0];
  return row ? { status: row.status, prestadorId: row.prestador_id } : null;
}

export class PedidoMudou extends Error {
  constructor() {
    super("PEDIDO_MUDOU");
  }
}

export const clienteLink = (id: number) => `/cliente/pedidos/${id}`;
export const prestadorLink = (id: number) => `/prestador/pedidos/${id}`;
