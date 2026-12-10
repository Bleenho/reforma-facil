import type { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db/prisma";
import { formatDate, startOfTodayBR } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { notify } from "@/server/avisos/avisos";
import type { SessionUser } from "@/server/auth/session";
import { notifyPrestadoresPedidoNovoDeNovo } from "@/server/pedidos/fluxo";
import { transition } from "@/server/pedidos/status";
import { fail, ok, type Result } from "@/server/result";
import { clienteLink, lockPedido, pedidoContexto, prestadorLink } from "./contexto";

export const MAX_DATAS = 5;
export const VALIDADE_PADRAO_DIAS = 7;
const MAX_VALOR_CENTAVOS = 10_000_000_00; // R$ 10 milhões
const DAY_MS = 24 * 60 * 60 * 1000;

type Tx = Prisma.TransactionClient;

function checkDatas(datas: (Date | null)[], now: Date): { datas: Date[] } | { error: string } {
  const valid = datas.filter((d): d is Date => d !== null);
  if (valid.length !== datas.length) return { error: "Uma das datas é inválida." };
  const unique = [...new Map(valid.map((d) => [d.getTime(), d])).values()].sort(
    (a, b) => a.getTime() - b.getTime(),
  );
  if (unique.length === 0) return { error: "Informe pelo menos uma data." };
  if (unique.length > MAX_DATAS) return { error: `No máximo ${MAX_DATAS} datas.` };
  const today = startOfTodayBR(now);
  if (unique.some((d) => d < today)) return { error: "As datas precisam ser de hoje em diante." };
  if (unique.some((d) => d.getTime() > now.getTime() + 365 * DAY_MS))
    return { error: "Escolha datas nos próximos 12 meses." };
  return { datas: unique };
}

function checkValor(valor: number | null): string | null {
  if (valor === null || !Number.isSafeInteger(valor) || valor <= 0)
    return "Informe um valor válido.";
  if (valor > MAX_VALOR_CENTAVOS) return "Valor alto demais.";
  return null;
}

/** Marca como expirados os orçamentos vencidos (checado na leitura e antes de aceitar). */
export async function expirarVencidos(pedidoId: number, now = new Date()) {
  const vencidos = await getPrisma().orcamento.findMany({
    where: { pedidoId, situacao: { in: ["enviado", "em_negociacao"] }, validoAte: { lt: now } },
    select: { id: true },
  });
  if (vencidos.length === 0) return;
  const ids = vencidos.map((o) => o.id);
  await getPrisma().$transaction([
    getPrisma().orcamento.updateMany({
      where: { id: { in: ids }, situacao: { in: ["enviado", "em_negociacao"] } },
      data: { situacao: "expirado" },
    }),
    getPrisma().rodadaNegociacao.updateMany({
      where: { orcamentoId: { in: ids }, situacao: "pendente" },
      data: { situacao: "recusada", respondidaEm: now },
    }),
  ]);
}

export async function listOrcamentos(pedidoId: number, now = new Date()) {
  await expirarVencidos(pedidoId, now);
  return getPrisma().orcamento.findMany({
    where: { pedidoId },
    orderBy: { createdAt: "desc" },
    include: {
      prestador: { select: { user: { select: { name: true } } } },
      rodadas: {
        orderBy: { createdAt: "asc" },
        include: { autor: { select: { name: true, role: true } } },
      },
    },
  });
}

/** Prestador que pegou o pedido envia o orçamento (direto ou depois da visita). */
export async function enviarOrcamento(
  user: SessionUser,
  pedidoId: number,
  input: {
    valorCentavos: number | null;
    datas: (Date | null)[];
    observacao?: string;
    validadeDias?: number;
  },
  now = new Date(),
): Promise<Result<{ id: number }>> {
  const ctx = await pedidoContexto(user, pedidoId);
  if (!ctx?.isPrestador || !ctx.pedido.prestadorId) return fail("Pedido não encontrado.");
  if (!["pego", "visita_marcada", "orcado", "em_negociacao"].includes(ctx.pedido.status)) {
    return fail("Não dá para enviar orçamento neste momento do pedido.");
  }
  const valorErro = checkValor(input.valorCentavos);
  if (valorErro) return fail(valorErro);
  const datas = checkDatas(input.datas, now);
  if ("error" in datas) return fail(datas.error);
  const observacao = input.observacao?.trim().slice(0, 1000) || null;
  const dias = Math.min(30, Math.max(1, Math.round(input.validadeDias ?? VALIDADE_PADRAO_DIAS)));
  const validoAte = new Date(startOfTodayBR(now).getTime() + (dias + 1) * DAY_MS - 1);
  const prestadorId = ctx.pedido.prestadorId;

  const created = await getPrisma()
    .$transaction(async (tx) => {
      // Confere de novo com o pedido travado: aceite/recusa ao mesmo tempo não deixa orçamento solto.
      const locked = await lockPedido(tx, pedidoId);
      if (
        !locked ||
        locked.prestadorId !== prestadorId ||
        !["pego", "visita_marcada", "orcado", "em_negociacao"].includes(locked.status)
      ) {
        throw new Error("PEDIDO_MUDOU");
      }
      await tx.orcamento.updateMany({
        where: { pedidoId, situacao: { in: ["enviado", "em_negociacao"] } },
        data: { situacao: "substituido" },
      });
      await tx.rodadaNegociacao.updateMany({
        where: { orcamento: { pedidoId }, situacao: "pendente" },
        data: { situacao: "recusada", respondidaEm: now },
      });
      const orcamento = await tx.orcamento.create({
        data: {
          pedidoId,
          prestadorId,
          valorCentavos: input.valorCentavos!,
          datas: datas.datas,
          observacao,
          validoAte,
        },
        select: { id: true },
      });
      if (locked.status !== "orcado") {
        const moved = await transition(tx, {
          pedidoId,
          from: ["pego", "visita_marcada", "em_negociacao"],
          to: "orcado",
          autorId: user.id,
          observacao: `Orçamento de ${formatBRL(input.valorCentavos!)}`,
          where: { prestadorId },
        });
        if (!moved) throw new Error("PEDIDO_MUDOU");
      }
      return orcamento;
    })
    .catch((error: unknown) => {
      if (error instanceof Error && error.message === "PEDIDO_MUDOU") return null;
      throw error;
    });
  if (!created) return fail("O pedido mudou. Atualize a página.");

  await notify([
    {
      destinatarioId: ctx.pedido.clienteId,
      tipo: "orcamento_recebido",
      pedidoId,
      texto: `Você recebeu um orçamento de ${formatBRL(input.valorCentavos!)} para ${ctx.pedido.subsegmento.nome}. Vale até ${formatDate(validoAte)}.`,
      link: clienteLink(pedidoId),
    },
  ]);
  return ok(created);
}

async function orcamentoParaCliente(user: SessionUser, orcamentoId: number, now: Date) {
  const orcamento = await getPrisma().orcamento.findUnique({ where: { id: orcamentoId } });
  if (!orcamento) return null;
  await expirarVencidos(orcamento.pedidoId, now);
  const ctx = await pedidoContexto(user, orcamento.pedidoId);
  if (!ctx?.isCliente) return null;
  const fresh = await getPrisma().orcamento.findUniqueOrThrow({ where: { id: orcamentoId } });
  return { orcamento: fresh, ctx };
}

/** Fecha o negócio dentro da transação: orçamento aceito, pedido fechado, negócio criado. */
async function fecharNegocio(
  tx: Tx,
  args: {
    orcamentoId: number;
    pedidoId: number;
    prestadorId: number;
    valorCentavos: number;
    data: Date;
    autorId: string;
    from: ("orcado" | "em_negociacao")[];
    now: Date;
  },
) {
  // Validade checada no próprio UPDATE (sem janela entre a leitura e a gravação).
  const accepted = await tx.orcamento.updateMany({
    where: {
      id: args.orcamentoId,
      situacao: { in: ["enviado", "em_negociacao"] },
      validoAte: { gte: args.now },
    },
    data: { situacao: "aceito" },
  });
  if (accepted.count !== 1) throw new Error("PEDIDO_MUDOU");
  const moved = await transition(tx, {
    pedidoId: args.pedidoId,
    from: args.from,
    to: "fechado",
    autorId: args.autorId,
    observacao: `Negócio fechado: ${formatBRL(args.valorCentavos)} em ${formatDate(args.data)}`,
    where: { prestadorId: args.prestadorId },
  });
  if (!moved) throw new Error("PEDIDO_MUDOU");
  await tx.negocio.create({
    data: {
      pedidoId: args.pedidoId,
      orcamentoId: args.orcamentoId,
      prestadorId: args.prestadorId,
      valorCentavos: args.valorCentavos,
      dataServico: args.data,
    },
  });
  return true;
}

async function avisarFechamento(pedidoId: number, valor: number, data: Date) {
  const pedido = await getPrisma().pedidoOrcamento.findUniqueOrThrow({
    where: { id: pedidoId },
    select: {
      clienteId: true,
      subsegmento: { select: { nome: true } },
      prestador: { select: { userId: true } },
    },
  });
  const texto = `Negócio fechado: ${pedido.subsegmento.nome}, ${formatBRL(valor)}, serviço em ${formatDate(data)}.`;
  await notify([
    {
      destinatarioId: pedido.clienteId,
      tipo: "negocio_fechado",
      pedidoId,
      texto,
      link: clienteLink(pedidoId),
      chave: `negocio_fechado:${pedidoId}:c`,
    },
    ...(pedido.prestador
      ? [
          {
            destinatarioId: pedido.prestador.userId,
            tipo: "negocio_fechado" as const,
            pedidoId,
            texto,
            link: prestadorLink(pedidoId),
            chave: `negocio_fechado:${pedidoId}:p`,
          },
        ]
      : []),
  ]);
}

const runTx = async <T>(fn: (tx: Tx) => Promise<T>): Promise<T | null> =>
  getPrisma()
    .$transaction(fn)
    .catch((error: unknown) => {
      if (error instanceof Error && error.message === "PEDIDO_MUDOU") return null;
      throw error;
    });

/** Cliente aceita o orçamento escolhendo uma das datas propostas: negócio fechado. */
export async function aceitarOrcamento(
  user: SessionUser,
  orcamentoId: number,
  data: Date | null,
  now = new Date(),
): Promise<Result> {
  const found = await orcamentoParaCliente(user, orcamentoId, now);
  if (!found) return fail("Orçamento não encontrado.");
  const { orcamento } = found;
  if (orcamento.situacao === "expirado")
    return fail("Este orçamento venceu. Peça um novo ao prestador.");
  if (!["enviado", "em_negociacao"].includes(orcamento.situacao))
    return fail("Este orçamento não está mais aberto.");
  if (!data || !orcamento.datas.some((d) => d.getTime() === data.getTime()))
    return fail("Escolha uma das datas do orçamento.");

  const done = await runTx(async (tx) => {
    await tx.rodadaNegociacao.updateMany({
      where: { orcamentoId, situacao: "pendente" },
      data: { situacao: "recusada", respondidaEm: now },
    });
    return fecharNegocio(tx, {
      orcamentoId,
      pedidoId: orcamento.pedidoId,
      prestadorId: orcamento.prestadorId,
      valorCentavos: orcamento.valorCentavos,
      data,
      autorId: user.id,
      from: ["orcado", "em_negociacao"],
      now,
    });
  });
  if (!done) return fail("O pedido mudou. Atualize a página.");
  await avisarFechamento(orcamento.pedidoId, orcamento.valorCentavos, data);
  return ok(undefined);
}

/** Cliente sugere outras datas e/ou pede outro valor. */
export async function contraproposta(
  user: SessionUser,
  orcamentoId: number,
  input: { valorCentavos: number | null; datas: (Date | null)[]; mensagem?: string },
  now = new Date(),
): Promise<Result> {
  const found = await orcamentoParaCliente(user, orcamentoId, now);
  if (!found) return fail("Orçamento não encontrado.");
  const { orcamento, ctx } = found;
  if (orcamento.situacao === "expirado")
    return fail("Este orçamento venceu. Peça um novo ao prestador.");
  if (orcamento.situacao !== "enviado")
    return fail("Espere a resposta do prestador à sua última proposta.");
  if (input.valorCentavos === null && input.datas.length === 0)
    return fail("Sugira outro valor ou outras datas.");
  if (input.valorCentavos !== null) {
    const erro = checkValor(input.valorCentavos);
    if (erro) return fail(erro);
  }
  let datas: Date[] = [];
  if (input.datas.length > 0) {
    const checked = checkDatas(input.datas, now);
    if ("error" in checked) return fail(checked.error);
    datas = checked.datas;
  }
  const done = await runTx(async (tx) => {
    const updated = await tx.orcamento.updateMany({
      where: { id: orcamentoId, situacao: "enviado" },
      data: { situacao: "em_negociacao" },
    });
    if (updated.count !== 1) return false;
    await tx.rodadaNegociacao.create({
      data: {
        orcamentoId,
        autorId: user.id,
        valorCentavos: input.valorCentavos,
        datas,
        mensagem: input.mensagem?.trim().slice(0, 500) || null,
      },
    });
    const moved = await transition(tx, {
      pedidoId: orcamento.pedidoId,
      from: "orcado",
      to: "em_negociacao",
      autorId: user.id,
      observacao: "Cliente fez uma contraproposta",
    });
    if (!moved) throw new Error("PEDIDO_MUDOU");
    return true;
  });
  if (!done) return fail("O pedido mudou. Atualize a página.");
  const partes = [
    input.valorCentavos !== null ? `valor ${formatBRL(input.valorCentavos)}` : null,
    datas.length ? `datas ${datas.map(formatDate).join(", ")}` : null,
  ]
    .filter(Boolean)
    .join(" e ");
  await notify([
    {
      destinatarioId: ctx.pedido.prestador!.userId,
      tipo: "contraproposta",
      pedidoId: orcamento.pedidoId,
      texto: `O cliente fez uma contraproposta no pedido #${orcamento.pedidoId}: ${partes}.`,
      link: prestadorLink(orcamento.pedidoId),
    },
  ]);
  return ok(undefined);
}

/** Prestador aceita (escolhendo a data) ou recusa a contraproposta. */
export async function responderContraproposta(
  user: SessionUser,
  rodadaId: number,
  aceitar: boolean,
  data: Date | null,
  now = new Date(),
): Promise<Result> {
  const rodada = await getPrisma().rodadaNegociacao.findUnique({
    where: { id: rodadaId },
    include: { orcamento: true },
  });
  if (!rodada || rodada.situacao !== "pendente")
    return fail("Esta contraproposta não está mais aberta.");
  await expirarVencidos(rodada.orcamento.pedidoId, now);
  const ctx = await pedidoContexto(user, rodada.orcamento.pedidoId);
  if (!ctx?.isPrestador || ctx.pedido.prestadorId !== rodada.orcamento.prestadorId)
    return fail("Pedido não encontrado.");
  const orcamento = await getPrisma().orcamento.findUniqueOrThrow({
    where: { id: rodada.orcamentoId },
  });
  if (orcamento.situacao !== "em_negociacao")
    return fail("Este orçamento não está mais em negociação (pode ter vencido).");

  if (!aceitar) {
    const done = await runTx(async (tx) => {
      const r = await tx.rodadaNegociacao.updateMany({
        where: { id: rodadaId, situacao: "pendente" },
        data: { situacao: "recusada", respondidaEm: now },
      });
      if (r.count !== 1) return false;
      await tx.orcamento.update({ where: { id: orcamento.id }, data: { situacao: "enviado" } });
      const moved = await transition(tx, {
        pedidoId: orcamento.pedidoId,
        from: "em_negociacao",
        to: "orcado",
        autorId: user.id,
        observacao: "Prestador recusou a contraproposta; vale o orçamento original",
      });
      if (!moved) throw new Error("PEDIDO_MUDOU");
      return true;
    });
    if (!done) return fail("O pedido mudou. Atualize a página.");
    await notify([
      {
        destinatarioId: ctx.pedido.clienteId,
        tipo: "orcamento_resposta",
        pedidoId: orcamento.pedidoId,
        texto: `O prestador não aceitou a contraproposta. O orçamento original continua valendo até ${formatDate(orcamento.validoAte)}.`,
        link: clienteLink(orcamento.pedidoId),
      },
    ]);
    return ok(undefined);
  }

  const opcoes = rodada.datas.length > 0 ? rodada.datas : orcamento.datas;
  if (!data || !opcoes.some((d) => d.getTime() === data.getTime()))
    return fail("Escolha uma das datas propostas.");
  const valor = rodada.valorCentavos ?? orcamento.valorCentavos;
  const done = await runTx(async (tx) => {
    const r = await tx.rodadaNegociacao.updateMany({
      where: { id: rodadaId, situacao: "pendente" },
      data: { situacao: "aceita", respondidaEm: now },
    });
    if (r.count !== 1) return false;
    if (valor !== orcamento.valorCentavos) {
      await tx.orcamento.update({ where: { id: orcamento.id }, data: { valorCentavos: valor } });
    }
    return fecharNegocio(tx, {
      orcamentoId: orcamento.id,
      pedidoId: orcamento.pedidoId,
      prestadorId: orcamento.prestadorId,
      valorCentavos: valor,
      data,
      autorId: user.id,
      from: ["em_negociacao"],
      now,
    });
  });
  if (!done) return fail("O pedido mudou. Atualize a página.");
  await avisarFechamento(orcamento.pedidoId, valor, data);
  return ok(undefined);
}

/**
 * Cliente recusa o orçamento de vez: a negociação com aquele prestador acaba e
 * o pedido volta para a fila (outro prestador pode pegar). O prestador é avisado.
 */
export async function recusarOrcamento(
  user: SessionUser,
  orcamentoId: number,
  motivo?: string,
  now = new Date(),
): Promise<Result> {
  const found = await orcamentoParaCliente(user, orcamentoId, now);
  if (!found) return fail("Orçamento não encontrado.");
  const { orcamento, ctx } = found;
  if (!["enviado", "em_negociacao", "expirado"].includes(orcamento.situacao))
    return fail("Este orçamento não está mais aberto.");
  const prestadorUserId = ctx.pedido.prestador?.userId;
  const done = await runTx(async (tx) => {
    await tx.orcamento.update({ where: { id: orcamentoId }, data: { situacao: "recusado" } });
    await tx.rodadaNegociacao.updateMany({
      where: { orcamentoId, situacao: "pendente" },
      data: { situacao: "recusada", respondidaEm: now },
    });
    await tx.visitaTecnica.updateMany({
      where: { pedidoId: orcamento.pedidoId, situacao: { in: ["proposta", "confirmada"] } },
      data: { situacao: "cancelada", respondidaEm: now },
    });
    const moved = await transition(tx, {
      pedidoId: orcamento.pedidoId,
      from: ["orcado", "em_negociacao"],
      to: "aberto",
      autorId: user.id,
      observacao: motivo?.trim()
        ? `Cliente recusou o orçamento: ${motivo.trim().slice(0, 200)}`
        : "Cliente recusou o orçamento",
      where: { prestadorId: orcamento.prestadorId },
      data: { prestadorId: null, pegoEm: null },
    });
    if (!moved) throw new Error("PEDIDO_MUDOU");
    return true;
  });
  if (!done) return fail("O pedido mudou. Atualize a página.");
  if (prestadorUserId) {
    await notify([
      {
        destinatarioId: prestadorUserId,
        tipo: "orcamento_recusado",
        pedidoId: orcamento.pedidoId,
        texto: `O cliente recusou seu orçamento do pedido #${orcamento.pedidoId}. A negociação foi encerrada.`,
        link: "/prestador/meus-pedidos",
      },
    ]);
  }
  await notifyPrestadoresPedidoNovoDeNovo(orcamento.pedidoId, orcamento.prestadorId);
  return ok(undefined);
}
