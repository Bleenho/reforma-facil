import type { Prisma } from "@/generated/prisma/client";
import type { StatusPedido } from "@/generated/prisma/enums";

/**
 * Transições permitidas do pedido (objetivos 6, 8 e 9).
 * - aberto → pego (prestador pega) | cancelado (cliente)
 * - pego / visita_marcada / orcado / em_negociacao → aberto (prestador solta)
 * - pego ⇄ visita_marcada (visita marcada / desmarcada)
 * - pego / visita_marcada → orcado (orçamento enviado)
 * - orcado → em_negociacao (contraproposta) | fechado (aceite) | aberto (cliente recusa: volta para a fila)
 * - em_negociacao → orcado (nova proposta) | fechado | aberto (recusa)
 * - qualquer um antes de fechado → cancelado (cliente)
 * - fechado → concluido | cancelado (serviço cancelado)
 * - concluido e cancelado: fim.
 * O "expirado" é do orçamento (objetivo 8), não do pedido.
 */
export const TRANSITIONS: Record<StatusPedido, readonly StatusPedido[]> = {
  aberto: ["pego", "cancelado"],
  pego: ["aberto", "visita_marcada", "orcado", "cancelado"],
  visita_marcada: ["pego", "aberto", "orcado", "cancelado"],
  orcado: ["em_negociacao", "fechado", "aberto", "cancelado"],
  em_negociacao: ["orcado", "fechado", "aberto", "cancelado"],
  fechado: ["concluido", "cancelado"],
  concluido: [],
  cancelado: [],
};

export function canTransition(from: StatusPedido, to: StatusPedido): boolean {
  return TRANSITIONS[from].includes(to);
}

/** Antes do fechamento: o cliente ainda pode cancelar o pedido. */
export const CANCELAVEL_PELO_CLIENTE: readonly StatusPedido[] = [
  "aberto",
  "pego",
  "visita_marcada",
  "orcado",
  "em_negociacao",
];

/** Com prestador trabalhando no pedido (pode soltar, conversar, orçar). */
export const EM_ANDAMENTO: readonly StatusPedido[] = [
  "pego",
  "visita_marcada",
  "orcado",
  "em_negociacao",
];

type Tx = Prisma.TransactionClient;

/**
 * Muda o status de forma atômica: só muda se o pedido ainda estiver em
 * `from` (e nas condições extras); grava o histórico com data e autor.
 * Devolve false se outra ação mudou o pedido antes (ou a transição não vale).
 */
export async function transition(
  tx: Tx,
  args: {
    pedidoId: number;
    from: StatusPedido | readonly StatusPedido[];
    to: StatusPedido;
    autorId: string;
    observacao?: string;
    where?: Prisma.PedidoOrcamentoWhereInput;
    data?: Prisma.PedidoOrcamentoUncheckedUpdateManyInput;
  },
): Promise<boolean> {
  const fromList = (typeof args.from === "string" ? [args.from] : args.from).filter((f) =>
    canTransition(f, args.to),
  );
  if (fromList.length === 0) return false;
  const current = await tx.pedidoOrcamento.findUnique({
    where: { id: args.pedidoId },
    select: { status: true },
  });
  if (!current || !fromList.includes(current.status)) return false;
  const updated = await tx.pedidoOrcamento.updateMany({
    where: { AND: [{ id: args.pedidoId, status: current.status }, args.where ?? {}] },
    data: { ...args.data, status: args.to },
  });
  if (updated.count !== 1) return false;
  await tx.pedidoHistorico.create({
    data: {
      pedidoId: args.pedidoId,
      de: current.status,
      para: args.to,
      autorId: args.autorId,
      observacao: args.observacao?.slice(0, 300),
    },
  });
  return true;
}
