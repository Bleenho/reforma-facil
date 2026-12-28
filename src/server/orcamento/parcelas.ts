import type { Prisma } from "@/generated/prisma/client";
import type { StatusParcela } from "@/generated/prisma/enums";
import { getPrisma } from "@/lib/db/prisma";
import { formatBRL } from "@/lib/money";
import { notify } from "@/server/avisos/avisos";
import type { SessionUser } from "@/server/auth/session";
import { fail, ok, type Result } from "@/server/result";
import { clienteLink, pedidoContexto } from "./contexto";

type Tx = Prisma.TransactionClient;

export const STATUS_PARCELA_LABEL: Record<StatusParcela, string> = {
  prevista: "Prevista",
  liberada: "Liberada",
  paga: "Paga",
};

/** Transições válidas: prevista → liberada → paga. Nada volta atrás. */
export const TRANSICOES_PARCELA: Record<StatusParcela, StatusParcela[]> = {
  prevista: ["liberada"],
  liberada: ["paga"],
  paga: [],
};

/**
 * Parcelas do negócio de um pedido, com o histórico de cada uma. Cliente e
 * prestador do pedido e os donos veem; os donos só leem. Outras pessoas: null.
 */
export async function listParcelas(user: SessionUser, pedidoId: number) {
  const ctx = await pedidoContexto(user, pedidoId);
  if (!ctx || (!ctx.isCliente && !ctx.isPrestador && !ctx.isDono)) return null;
  const negocio = await getPrisma().negocio.findUnique({
    where: { pedidoId },
    select: {
      id: true,
      exigeAprovacaoEtapa: true,
      parcelas: {
        orderBy: { ordem: "asc" },
        include: {
          historico: {
            orderBy: { createdAt: "asc" },
            include: { autor: { select: { name: true, role: true } } },
          },
        },
      },
    },
  });
  return negocio;
}

/** Parcela do negócio de um pedido do prestador logado (nunca de outro prestador). */
async function parcelaDoPrestador(user: SessionUser, parcelaId: number) {
  if (user.role !== "prestador") return null;
  const parcela = await getPrisma().negocioParcela.findUnique({
    where: { id: parcelaId },
    include: {
      negocio: { select: { id: true, pedidoId: true, situacao: true, exigeAprovacaoEtapa: true } },
    },
  });
  if (!parcela) return null;
  const ctx = await pedidoContexto(user, parcela.negocio.pedidoId);
  if (!ctx?.isPrestador) return null;
  return { parcela, ctx };
}

/**
 * Muda o status de uma parcela (atômico: o UPDATE confere o status de origem)
 * e grava o histórico com autor e data. Devolve false se outra ação chegou antes.
 */
export async function mudarStatusParcela(
  tx: Tx,
  args: {
    parcelaId: number;
    de: StatusParcela;
    para: StatusParcela;
    autorId: string;
    observacao?: string;
    now?: Date;
  },
): Promise<boolean> {
  if (!TRANSICOES_PARCELA[args.de].includes(args.para)) return false;
  const now = args.now ?? new Date();
  const updated = await tx.negocioParcela.updateMany({
    where: { id: args.parcelaId, status: args.de },
    data: {
      status: args.para,
      ...(args.para === "liberada" ? { liberadaEm: now } : { pagaEm: now }),
    },
  });
  if (updated.count !== 1) return false;
  await tx.parcelaHistorico.create({
    data: {
      parcelaId: args.parcelaId,
      de: args.de,
      para: args.para,
      autorId: args.autorId,
      observacao: args.observacao ?? null,
    },
  });
  return true;
}

/**
 * Prestador libera uma parcela prevista (ex.: terminou uma fase). Se os donos
 * exigem aprovação da etapa no segmento, só libera quando a etapa ligada à
 * parcela foi aprovada pelo cliente (o aceite do cliente já libera sozinho).
 */
export async function liberarParcela(
  user: SessionUser,
  parcelaId: number,
  now = new Date(),
): Promise<Result> {
  const found = await parcelaDoPrestador(user, parcelaId);
  if (!found) return fail("Parcela não encontrada.");
  const { parcela, ctx } = found;
  if (parcela.negocio.situacao === "cancelado") return fail("O serviço foi cancelado.");
  if (parcela.status !== "prevista") return fail("Esta parcela já foi liberada.");
  if (parcela.negocio.exigeAprovacaoEtapa) {
    const aprovada = await getPrisma().etapaObra.count({
      where: { parcelaId, situacao: "aprovada" },
    });
    if (aprovada === 0) {
      return fail("Neste serviço a parcela só é liberada depois que o cliente aprova a etapa.");
    }
  }
  const done = await getPrisma().$transaction((tx) =>
    mudarStatusParcela(tx, {
      parcelaId,
      de: "prevista",
      para: "liberada",
      autorId: user.id,
      now,
    }),
  );
  if (!done) return fail("Esta parcela já foi liberada.");
  await notify([
    {
      destinatarioId: ctx.pedido.clienteId,
      tipo: "parcela_liberada",
      pedidoId: parcela.negocio.pedidoId,
      texto: `Parcela de ${formatBRL(parcela.valorCentavos)} liberada no pedido #${parcela.negocio.pedidoId}.`,
      link: clienteLink(parcela.negocio.pedidoId),
      chave: `parcela_liberada:${parcelaId}`,
    },
  ]);
  return ok(undefined);
}

/**
 * Prestador registra que recebeu a parcela (sem Asaas, por enquanto). O cliente
 * não precisa confirmar; ele só é avisado. Donos só leem.
 */
export async function marcarParcelaPaga(
  user: SessionUser,
  parcelaId: number,
  now = new Date(),
): Promise<Result> {
  const found = await parcelaDoPrestador(user, parcelaId);
  if (!found) return fail("Parcela não encontrada.");
  const { parcela, ctx } = found;
  if (parcela.status === "paga") return fail("Esta parcela já está paga.");
  if (parcela.status !== "liberada") return fail("Libere a parcela antes de marcar como paga.");
  const done = await getPrisma().$transaction((tx) =>
    mudarStatusParcela(tx, {
      parcelaId,
      de: "liberada",
      para: "paga",
      autorId: user.id,
      now,
    }),
  );
  if (!done) return fail("Esta parcela já está paga.");
  await notify([
    {
      destinatarioId: ctx.pedido.clienteId,
      tipo: "parcela_paga",
      pedidoId: parcela.negocio.pedidoId,
      texto: `O prestador registrou o pagamento de ${formatBRL(parcela.valorCentavos)} no pedido #${parcela.negocio.pedidoId}.`,
      link: clienteLink(parcela.negocio.pedidoId),
      chave: `parcela_paga:${parcelaId}`,
    },
  ]);
  return ok(undefined);
}

/**
 * Parcelas que deveriam estar pagas antes da conclusão (entrada e parcelas do
 * meio ainda não pagas). A parcela da conclusão não conta: ela é paga junto
 * com o fim do serviço. Concluir com parcela em aberto só avisa, não bloqueia.
 */
export async function alertaParcelasEmAberto(negocioId: number): Promise<string | null> {
  const abertas = await getPrisma().negocioParcela.findMany({
    where: { negocioId, tipo: { not: "conclusao" }, status: { not: "paga" } },
    select: { valorCentavos: true },
  });
  if (abertas.length === 0) return null;
  const total = abertas.reduce((soma, p) => soma + p.valorCentavos, 0);
  return `Há ${abertas.length === 1 ? "1 parcela" : `${abertas.length} parcelas`} em aberto (${formatBRL(total)}). O serviço segue, mas combine o pagamento.`;
}
