import type { Prisma } from "@/generated/prisma/client";
import type { StatusPedido } from "@/generated/prisma/enums";
import { pedidoResumoSelect } from "@/components/pedido-resumo";
import { getPrisma } from "@/lib/db/prisma";
import { parseDateOnly } from "@/lib/dates";

export const DONOS_PAGE_SIZE = 25;

const STATUS = [
  "aberto",
  "pego",
  "visita_marcada",
  "orcado",
  "em_negociacao",
  "fechado",
  "concluido",
  "cancelado",
] as const;

export type FiltrosPedidos = {
  status?: StatusPedido;
  prestadorId?: number | "nenhum";
  cidadeId?: number;
  subsegmentoId?: number;
  de?: Date;
  ate?: Date;
  page?: number;
};

/** Lê os filtros da URL com segurança (valores inválidos são ignorados). */
export function parseFiltros(
  params: Record<string, string | string[] | undefined>,
): FiltrosPedidos {
  const get = (k: string) =>
    typeof params[k] === "string" ? (params[k] as string).slice(0, 40) : "";
  const num = (k: string) => {
    const n = Number(get(k));
    return Number.isSafeInteger(n) && n > 0 && n <= 2_147_483_647 ? n : undefined;
  };
  const date = (k: string, endOfDay = false) => {
    const v = get(k);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return undefined;
    if (!parseDateOnly(v)) return undefined;
    const d = new Date(`${v}T${endOfDay ? "23:59:59.999" : "00:00:00.000"}-03:00`);
    return Number.isNaN(d.getTime()) ? undefined : d;
  };
  const status = get("status");
  return {
    status: (STATUS as readonly string[]).includes(status) ? (status as StatusPedido) : undefined,
    prestadorId: get("prestador") === "nenhum" ? "nenhum" : num("prestador"),
    cidadeId: num("cidade"),
    subsegmentoId: num("subsegmento"),
    de: date("de"),
    ate: date("ate", true),
    page: num("pagina") ?? 1,
  };
}

function whereFrom(f: FiltrosPedidos): Prisma.PedidoOrcamentoWhereInput {
  return {
    ...(f.status ? { status: f.status } : {}),
    ...(f.prestadorId === "nenhum"
      ? { prestadorId: null }
      : f.prestadorId
        ? { prestadorId: f.prestadorId }
        : {}),
    ...(f.cidadeId ? { cidadeId: f.cidadeId } : {}),
    ...(f.subsegmentoId ? { subsegmentoId: f.subsegmentoId } : {}),
    ...(f.de || f.ate
      ? { createdAt: { ...(f.de ? { gte: f.de } : {}), ...(f.ate ? { lte: f.ate } : {}) } }
      : {}),
  };
}

/** Todos os pedidos (inclusive os recém-abertos que ninguém pegou), com filtros, paginados. */
export async function listPedidosDonos(f: FiltrosPedidos) {
  const where = whereFrom(f);
  const page = Math.max(1, Math.min(f.page ?? 1, 1000));
  const [items, total] = await Promise.all([
    getPrisma().pedidoOrcamento.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * DONOS_PAGE_SIZE,
      take: DONOS_PAGE_SIZE,
      select: {
        id: true,
        status: true,
        createdAt: true,
        bairro: true,
        cidade: { select: { nome: true, uf: true } },
        subsegmento: { select: { nome: true, segmento: { select: { nome: true, slug: true } } } },
        prestador: { select: { id: true, user: { select: { name: true } } } },
        cliente: { select: { name: true } },
      },
    }),
    getPrisma().pedidoOrcamento.count({ where }),
  ]);
  return { items, total, page, pages: Math.max(1, Math.ceil(total / DONOS_PAGE_SIZE)) };
}

/** Opções dos filtros. */
export async function filtrosOptions() {
  const prisma = getPrisma();
  const [prestadores, cidades, subsegmentos] = await Promise.all([
    prisma.prestador.findMany({
      orderBy: { user: { name: "asc" } },
      select: { id: true, user: { select: { name: true } } },
    }),
    prisma.cidade.findMany({
      orderBy: [{ uf: "asc" }, { nome: "asc" }],
      select: { id: true, nome: true, uf: true },
    }),
    prisma.subsegmento.findMany({
      orderBy: [{ segmento: { ordem: "asc" } }, { ordem: "asc" }],
      select: { id: true, nome: true, segmento: { select: { nome: true } } },
    }),
  ]);
  return { prestadores, cidades, subsegmentos };
}

/** Detalhe completo para os donos: inclusive contato do cliente e prestador. */
export async function detalheParaDonos(pedidoId: number) {
  return getPrisma().pedidoOrcamento.findUnique({
    where: { id: pedidoId },
    select: {
      ...pedidoResumoSelect,
      pegoEm: true,
      cliente: {
        select: {
          email: true,
          name: true,
          clientePerfil: { select: { nome: true, telefone: true } },
        },
      },
      prestador: {
        select: { id: true, telefone: true, user: { select: { name: true, email: true } } },
      },
    },
  });
}

/** Pedidos de um prestador (para a tela do prestador, visão dos donos). */
export async function pedidosDoPrestador(prestadorId: number) {
  return getPrisma().pedidoOrcamento.findMany({
    where: { prestadorId },
    orderBy: { updatedAt: "desc" },
    take: 100,
    select: {
      id: true,
      status: true,
      createdAt: true,
      bairro: true,
      cidade: { select: { nome: true, uf: true } },
      subsegmento: { select: { nome: true } },
    },
  });
}

/** Números do painel: pedidos por status no período (criados no período). */
export async function contagemPorStatus(de?: Date, ate?: Date) {
  const rows = await getPrisma().pedidoOrcamento.groupBy({
    by: ["status"],
    where:
      de || ate ? { createdAt: { ...(de ? { gte: de } : {}), ...(ate ? { lte: ate } : {}) } } : {},
    _count: { _all: true },
  });
  const counts = Object.fromEntries(STATUS.map((s) => [s, 0])) as Record<StatusPedido, number>;
  for (const r of rows) counts[r.status] = r._count._all;
  return counts;
}
