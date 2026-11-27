import { pedidoResumoSelect } from "@/components/pedido-resumo";
import { getPrisma } from "@/lib/db/prisma";
import type { SessionUser } from "@/server/auth/session";
import { prestadorCanSeeWhere, prestadorIdOf } from "./acesso";

export const FILA_PAGE_SIZE = 20;

/** Campos da fila: nada de nome, telefone, e-mail do cliente nem endereço completo. */
const filaSelect = {
  id: true,
  createdAt: true,
  bairro: true,
  descricao: true,
  prazo: true,
  status: true,
  cidade: { select: { nome: true, uf: true } },
  subsegmento: { select: { nome: true, segmento: { select: { nome: true, slug: true } } } },
  _count: { select: { fotos: { where: { etapa: "pedido" } } } },
} as const;

/**
 * Fila do prestador da sessão (nunca de parâmetro do navegador): pedidos
 * abertos e livres dos subsegmentos e cidades que ele atende, do mais novo
 * para o mais antigo, paginados.
 */
export async function filaDoPrestador(user: SessionUser, page = 1) {
  const prestadorId = await prestadorIdOf(user);
  if (!prestadorId) return null;
  const where = {
    status: "aberto" as const,
    prestadorId: null,
    subsegmento: { ativo: true, segmento: { ativo: true }, prestadores: { some: { prestadorId } } },
    cidade: { prestadores: { some: { prestadorId } } },
  };
  const safePage = Math.max(1, Math.min(page, 1000));
  const [items, total] = await Promise.all([
    getPrisma().pedidoOrcamento.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (safePage - 1) * FILA_PAGE_SIZE,
      take: FILA_PAGE_SIZE,
      select: filaSelect,
    }),
    getPrisma().pedidoOrcamento.count({ where }),
  ]);
  return { items, total, page: safePage, pages: Math.max(1, Math.ceil(total / FILA_PAGE_SIZE)) };
}

/** Pedidos que o prestador da sessão pegou (só os dele). */
export async function meusPedidosDoPrestador(user: SessionUser) {
  const prestadorId = await prestadorIdOf(user);
  if (!prestadorId) return null;
  return getPrisma().pedidoOrcamento.findMany({
    where: { prestadorId },
    orderBy: [{ updatedAt: "desc" }],
    take: 200,
    select: filaSelect,
  });
}

/**
 * Detalhe para o prestador. Contato do cliente (nome, telefone, e-mail) só
 * depois que ELE pegou o pedido.
 */
export async function detalheParaPrestador(user: SessionUser, pedidoId: number) {
  const prestadorId = await prestadorIdOf(user);
  if (!prestadorId) return null;
  const pedido = await getPrisma().pedidoOrcamento.findFirst({
    where: { AND: [{ id: pedidoId }, prestadorCanSeeWhere(prestadorId)] },
    select: { ...pedidoResumoSelect, prestadorId: true, clienteId: true },
  });
  if (!pedido) return null;
  const isMine = pedido.prestadorId === prestadorId;
  // Contato só enquanto o pedido é dele e está ativo (não depois de cancelado).
  const ativo = ["pego", "visita_marcada", "orcado", "em_negociacao", "fechado", "concluido"];
  const contato =
    isMine && ativo.includes(pedido.status)
      ? await getPrisma().user.findUnique({
          where: { id: pedido.clienteId },
          select: { email: true, clientePerfil: { select: { nome: true, telefone: true } } },
        })
      : null;
  // O id do cliente não sai daqui.
  const { clienteId: _omit, ...rest } = pedido;
  void _omit;
  return {
    pedido: rest,
    isMine,
    contato: contato
      ? {
          nome: contato.clientePerfil?.nome ?? "",
          telefone: contato.clientePerfil?.telefone ?? "",
          email: contato.email,
        }
      : null,
  };
}

/** Detalhe para o cliente: o próprio pedido, com o prestador que pegou (nome e telefone). */
export async function detalheParaCliente(clienteId: string, pedidoId: number) {
  return getPrisma().pedidoOrcamento.findFirst({
    where: { id: pedidoId, clienteId },
    select: {
      ...pedidoResumoSelect,
      prestador: { select: { id: true, telefone: true, user: { select: { name: true } } } },
    },
  });
}
