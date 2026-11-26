import { getPrisma } from "@/lib/db/prisma";
import { formatDateTime } from "@/lib/dates";
import { notify } from "@/server/avisos/avisos";
import type { SessionUser } from "@/server/auth/session";
import { transition } from "@/server/pedidos/status";
import { fail, ok, type Result } from "@/server/result";
import { clienteLink, lockPedido, pedidoContexto, PedidoMudou, prestadorLink } from "./contexto";

const MIN_ANTECEDENCIA_MS = 30 * 60 * 1000;
const MAX_FUTURO_MS = 90 * 24 * 60 * 60 * 1000;

function checkDataVisita(dataHora: Date | null, now: Date): string | null {
  if (!dataHora) return "Escolha a data e o horário da visita.";
  if (dataHora.getTime() < now.getTime() + MIN_ANTECEDENCIA_MS)
    return "Escolha um horário no futuro.";
  if (dataHora.getTime() > now.getTime() + MAX_FUTURO_MS)
    return "Escolha uma data nos próximos 90 dias.";
  return null;
}

/** Visita ativa do pedido com o prestador atual (a de um prestador anterior não conta). */
export async function visitaAtiva(pedidoId: number, prestadorId: number | null) {
  if (!prestadorId) return null;
  return getPrisma().visitaTecnica.findFirst({
    where: { pedidoId, prestadorId, situacao: { in: ["proposta", "confirmada"] } },
    orderBy: { createdAt: "desc" },
    include: { propostaPor: { select: { name: true, role: true } } },
  });
}

/**
 * Propor visita (ou nova data). O prestador que pegou pode propor a qualquer
 * momento antes do orçamento; o cliente pode sugerir outra data quando já
 * existe uma visita proposta ou marcada. A visita anterior é substituída.
 */
export async function proporVisita(
  user: SessionUser,
  pedidoId: number,
  dataHora: Date | null,
  now = new Date(),
): Promise<Result> {
  const ctx = await pedidoContexto(user, pedidoId);
  if (!ctx || (!ctx.isCliente && !ctx.isPrestador)) return fail("Pedido não encontrado.");
  const { pedido } = ctx;
  if (!["pego", "visita_marcada"].includes(pedido.status) || !pedido.prestadorId) {
    return fail(
      "A visita só pode ser combinada enquanto o pedido está com o prestador, antes do orçamento.",
    );
  }
  const atual = await visitaAtiva(pedidoId, pedido.prestadorId);
  if (ctx.isCliente && !atual)
    return fail("O prestador propõe a visita; você pode sugerir outra data depois.");
  const erro = checkDataVisita(dataHora, now);
  if (erro) return fail(erro);

  const prestadorId = pedido.prestadorId;
  const done = await getPrisma()
    .$transaction(async (tx) => {
      // Confere de novo com o pedido travado (pode ter mudado desde a leitura).
      const locked = await lockPedido(tx, pedidoId);
      if (
        !locked ||
        locked.prestadorId !== prestadorId ||
        !["pego", "visita_marcada"].includes(locked.status)
      ) {
        throw new PedidoMudou();
      }
      await tx.visitaTecnica.updateMany({
        where: { pedidoId, situacao: { in: ["proposta", "confirmada"] } },
        data: { situacao: "substituida", respondidaEm: now },
      });
      await tx.visitaTecnica.create({
        data: { pedidoId, prestadorId, dataHora: dataHora!, propostaPorId: user.id },
      });
      if (locked.status === "visita_marcada") {
        const moved = await transition(tx, {
          pedidoId,
          from: "visita_marcada",
          to: "pego",
          autorId: user.id,
          observacao: "Nova data de visita proposta",
        });
        if (!moved) throw new PedidoMudou();
      }
      return true;
    })
    .catch((e: unknown) => (e instanceof PedidoMudou ? false : Promise.reject(e)));
  if (!done) return fail("O pedido mudou. Atualize a página.");

  const destino = ctx.isPrestador
    ? { id: pedido.clienteId, link: clienteLink(pedidoId) }
    : { id: pedido.prestador!.userId, link: prestadorLink(pedidoId) };
  await notify([
    {
      destinatarioId: destino.id,
      tipo: "visita",
      pedidoId,
      texto: `${user.name} propôs visita técnica em ${formatDateTime(dataHora!)}. Confirme ou sugira outro horário.`,
      link: destino.link,
    },
  ]);
  return ok(undefined);
}

/** Quem recebeu a proposta aceita (visita marcada) ou recusa. */
export async function responderVisita(
  user: SessionUser,
  visitaId: number,
  aceitar: boolean,
): Promise<Result> {
  const visita = await getPrisma().visitaTecnica.findUnique({ where: { id: visitaId } });
  if (!visita || visita.situacao !== "proposta")
    return fail("Esta proposta de visita não está mais aberta.");
  const ctx = await pedidoContexto(user, visita.pedidoId);
  if (!ctx || (!ctx.isCliente && !ctx.isPrestador)) return fail("Pedido não encontrado.");
  if (visita.prestadorId !== ctx.pedido.prestadorId)
    return fail("Esta proposta de visita não está mais aberta.");
  if (visita.propostaPorId === user.id) return fail("Espere a resposta da outra pessoa.");

  const now = new Date();
  const done = await getPrisma()
    .$transaction(async (tx) => {
      const updated = await tx.visitaTecnica.updateMany({
        where: { id: visitaId, situacao: "proposta" },
        data: { situacao: aceitar ? "confirmada" : "cancelada", respondidaEm: now },
      });
      if (updated.count !== 1) return false;
      if (aceitar) {
        const moved = await transition(tx, {
          pedidoId: visita.pedidoId,
          from: "pego",
          to: "visita_marcada",
          autorId: user.id,
          observacao: `Visita marcada para ${formatDateTime(visita.dataHora)}`,
        });
        if (!moved) throw new PedidoMudou();
      }
      return true;
    })
    .catch((e: unknown) => (e instanceof PedidoMudou ? false : Promise.reject(e)));
  if (!done) return fail("O pedido mudou. Atualize a página.");

  const outro = ctx.isCliente ? ctx.pedido.prestador!.userId : ctx.pedido.clienteId;
  await notify([
    {
      destinatarioId: outro,
      tipo: "visita",
      pedidoId: visita.pedidoId,
      texto: aceitar
        ? `Visita técnica confirmada para ${formatDateTime(visita.dataHora)}.`
        : `${user.name} não pode na data proposta para a visita. Combinem outro horário.`,
      link: ctx.isCliente ? prestadorLink(visita.pedidoId) : clienteLink(visita.pedidoId),
    },
  ]);
  return ok(undefined);
}

/** Cliente ou prestador cancela a visita (proposta ou marcada); o outro é avisado. */
export async function cancelarVisita(user: SessionUser, visitaId: number): Promise<Result> {
  const visita = await getPrisma().visitaTecnica.findUnique({ where: { id: visitaId } });
  if (!visita || !["proposta", "confirmada"].includes(visita.situacao)) {
    return fail("Esta visita não está mais ativa.");
  }
  const ctx = await pedidoContexto(user, visita.pedidoId);
  if (!ctx || (!ctx.isCliente && !ctx.isPrestador)) return fail("Pedido não encontrado.");
  if (visita.prestadorId !== ctx.pedido.prestadorId)
    return fail("Esta visita não está mais ativa.");

  const done = await getPrisma()
    .$transaction(async (tx) => {
      const updated = await tx.visitaTecnica.updateMany({
        where: { id: visitaId, situacao: { in: ["proposta", "confirmada"] } },
        data: { situacao: "cancelada", respondidaEm: new Date() },
      });
      if (updated.count !== 1) return false;
      if (ctx.pedido.status === "visita_marcada") {
        const moved = await transition(tx, {
          pedidoId: visita.pedidoId,
          from: "visita_marcada",
          to: "pego",
          autorId: user.id,
          observacao: "Visita cancelada",
        });
        if (!moved) throw new PedidoMudou();
      }
      return true;
    })
    .catch((e: unknown) => (e instanceof PedidoMudou ? false : Promise.reject(e)));
  if (!done) return fail("O pedido mudou. Atualize a página.");

  const outro = ctx.isCliente ? ctx.pedido.prestador!.userId : ctx.pedido.clienteId;
  await notify([
    {
      destinatarioId: outro,
      tipo: "visita",
      pedidoId: visita.pedidoId,
      texto: `${user.name} cancelou a visita técnica de ${formatDateTime(visita.dataHora)}.`,
      link: ctx.isCliente ? prestadorLink(visita.pedidoId) : clienteLink(visita.pedidoId),
    },
  ]);
  return ok(undefined);
}
