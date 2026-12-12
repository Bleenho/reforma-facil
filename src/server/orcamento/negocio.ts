import { getPrisma } from "@/lib/db/prisma";
import { formatDate, startOfTodayBR } from "@/lib/dates";
import { notify } from "@/server/avisos/avisos";
import type { SessionUser } from "@/server/auth/session";
import { transition } from "@/server/pedidos/status";
import { fail, ok, type Result } from "@/server/result";
import { clienteLink, pedidoContexto, prestadorLink } from "./contexto";
import { alertaParcelasEmAberto } from "./parcelas";

export async function getNegocio(pedidoId: number) {
  return getPrisma().negocio.findUnique({ where: { pedidoId } });
}

async function negocioDoUsuario(user: SessionUser, negocioId: number) {
  const negocio = await getPrisma().negocio.findUnique({ where: { id: negocioId } });
  if (!negocio) return null;
  const ctx = await pedidoContexto(user, negocio.pedidoId);
  if (!ctx || (!ctx.isCliente && !ctx.isPrestador)) return null;
  return { negocio, ctx };
}

const outroLado = (
  ctx: NonNullable<Awaited<ReturnType<typeof pedidoContexto>>>,
  pedidoId: number,
) =>
  ctx.isCliente
    ? { id: ctx.pedido.prestador!.userId, link: prestadorLink(pedidoId) }
    : { id: ctx.pedido.clienteId, link: clienteLink(pedidoId) };

/** Cliente ou prestador remarca o serviço agendado; o outro é avisado. */
export async function remarcarServico(
  user: SessionUser,
  negocioId: number,
  novaData: Date | null,
  motivo?: string,
  now = new Date(),
): Promise<Result> {
  const found = await negocioDoUsuario(user, negocioId);
  if (!found) return fail("Negócio não encontrado.");
  const { negocio, ctx } = found;
  if (negocio.situacao !== "agendado" || ctx.pedido.status !== "fechado")
    return fail("Este serviço não pode mais ser remarcado.");
  if (!novaData || novaData < startOfTodayBR(now))
    return fail("Escolha uma data de hoje em diante.");
  if (novaData.getTime() > now.getTime() + 365 * 24 * 60 * 60 * 1000) {
    return fail("Escolha uma data nos próximos 12 meses.");
  }
  if (negocio.feitoPeloPrestadorEm) {
    return fail(
      "O prestador já marcou o serviço como feito. Confirme a conclusão ou fale com ele pelo chat.",
    );
  }
  if (novaData.getTime() === negocio.dataServico.getTime())
    return fail("Escolha uma data diferente.");
  const updated = await getPrisma().$transaction(async (tx) => {
    const r = await tx.negocio.updateMany({
      where: { id: negocioId, situacao: "agendado" },
      data: { dataServico: novaData, feitoPeloPrestadorEm: null },
    });
    if (r.count !== 1) return false;
    await tx.pedidoHistorico.create({
      data: {
        pedidoId: negocio.pedidoId,
        de: "fechado",
        para: "fechado",
        autorId: user.id,
        observacao: `Serviço remarcado de ${formatDate(negocio.dataServico)} para ${formatDate(novaData)}${motivo?.trim() ? `: ${motivo.trim().slice(0, 200)}` : ""}`,
      },
    });
    return true;
  });
  if (!updated) return fail("O serviço mudou. Atualize a página.");
  const outro = outroLado(ctx, negocio.pedidoId);
  await notify([
    {
      destinatarioId: outro.id,
      tipo: "servico_alterado",
      pedidoId: negocio.pedidoId,
      texto: `${user.name} remarcou o serviço para ${formatDate(novaData)}.`,
      link: outro.link,
    },
  ]);
  return ok(undefined);
}

/** Cliente ou prestador cancela o serviço agendado; o pedido fica cancelado e o outro é avisado. */
export async function cancelarServico(
  user: SessionUser,
  negocioId: number,
  motivo?: string,
): Promise<Result> {
  const found = await negocioDoUsuario(user, negocioId);
  if (!found) return fail("Negócio não encontrado.");
  const { negocio, ctx } = found;
  if (negocio.situacao !== "agendado") return fail("Este serviço não pode mais ser cancelado.");
  const done = await getPrisma()
    .$transaction(async (tx) => {
      const r = await tx.negocio.updateMany({
        where: { id: negocioId, situacao: "agendado" },
        data: { situacao: "cancelado" },
      });
      if (r.count !== 1) return false;
      const moved = await transition(tx, {
        pedidoId: negocio.pedidoId,
        from: "fechado",
        to: "cancelado",
        autorId: user.id,
        observacao: `Serviço cancelado pelo ${ctx.isCliente ? "cliente" : "prestador"}${motivo?.trim() ? `: ${motivo.trim().slice(0, 200)}` : ""}`,
      });
      if (!moved) throw new Error("PEDIDO_MUDOU");
      return true;
    })
    .catch((e: unknown) =>
      e instanceof Error && e.message === "PEDIDO_MUDOU" ? false : Promise.reject(e),
    );
  if (!done) return fail("O serviço mudou. Atualize a página.");
  const outro = outroLado(ctx, negocio.pedidoId);
  await notify([
    {
      destinatarioId: outro.id,
      tipo: "servico_alterado",
      pedidoId: negocio.pedidoId,
      texto: `${user.name} cancelou o serviço de ${formatDate(negocio.dataServico)}.`,
      link: outro.link,
    },
  ]);
  return ok(undefined);
}

/** Prestador marca o serviço como feito; o cliente é avisado para confirmar. */
export async function marcarServicoFeito(
  user: SessionUser,
  negocioId: number,
): Promise<Result<{ alerta: string | null }>> {
  const found = await negocioDoUsuario(user, negocioId);
  if (!found || !found.ctx.isPrestador) return fail("Negócio não encontrado.");
  const { negocio, ctx } = found;
  const r = await getPrisma().negocio.updateMany({
    where: { id: negocioId, situacao: "agendado", feitoPeloPrestadorEm: null },
    data: { feitoPeloPrestadorEm: new Date() },
  });
  if (r.count !== 1) return fail("Este serviço já foi marcado como feito ou não está agendado.");
  await notify([
    {
      destinatarioId: ctx.pedido.clienteId,
      tipo: "servico_concluido",
      pedidoId: negocio.pedidoId,
      texto: `${user.name} marcou o serviço de ${ctx.pedido.subsegmento.nome} como feito. Confirme a conclusão no app.`,
      link: clienteLink(negocio.pedidoId),
    },
  ]);
  // Parcela em aberto não bloqueia: só vira um alerta na resposta.
  return ok({ alerta: await alertaParcelasEmAberto(negocioId) });
}

/**
 * Cliente confirma a conclusão (depois que o prestador marcou como feito):
 * pedido concluído e aviso pedindo a avaliação (objetivo 10).
 */
export async function confirmarConclusao(
  user: SessionUser,
  negocioId: number,
): Promise<Result<{ alerta: string | null }>> {
  const found = await negocioDoUsuario(user, negocioId);
  if (!found || !found.ctx.isCliente) return fail("Negócio não encontrado.");
  const { negocio, ctx } = found;
  if (!negocio.feitoPeloPrestadorEm)
    return fail("O prestador ainda não marcou o serviço como feito.");
  const done = await getPrisma()
    .$transaction(async (tx) => {
      const r = await tx.negocio.updateMany({
        where: { id: negocioId, situacao: "agendado", feitoPeloPrestadorEm: { not: null } },
        data: { situacao: "concluido", confirmadoPeloClienteEm: new Date() },
      });
      if (r.count !== 1) return false;
      const moved = await transition(tx, {
        pedidoId: negocio.pedidoId,
        from: "fechado",
        to: "concluido",
        autorId: user.id,
        observacao: "Cliente confirmou a conclusão do serviço",
      });
      if (!moved) throw new Error("PEDIDO_MUDOU");
      return true;
    })
    .catch((e: unknown) =>
      e instanceof Error && e.message === "PEDIDO_MUDOU" ? false : Promise.reject(e),
    );
  if (!done) return fail("O serviço mudou. Atualize a página.");
  await onServicoConcluido(negocio.pedidoId);
  await notify([
    {
      destinatarioId: ctx.pedido.prestador!.userId,
      tipo: "servico_concluido",
      pedidoId: negocio.pedidoId,
      texto: `O cliente confirmou a conclusão do serviço do pedido #${negocio.pedidoId}.`,
      link: prestadorLink(negocio.pedidoId),
    },
  ]);
  return ok({ alerta: await alertaParcelasEmAberto(negocioId) });
}

/** Gatilho da conclusão: um único aviso pedindo a avaliação (idempotente). */
export async function onServicoConcluido(pedidoId: number) {
  const pedido = await getPrisma().pedidoOrcamento.findUnique({
    where: { id: pedidoId },
    select: {
      clienteId: true,
      status: true,
      subsegmento: { select: { nome: true } },
      prestador: { select: { user: { select: { name: true } } } },
    },
  });
  if (!pedido || pedido.status !== "concluido") return;
  await notify([
    {
      destinatarioId: pedido.clienteId,
      tipo: "pedir_avaliacao",
      pedidoId,
      chave: `pedir_avaliacao:${pedidoId}`,
      texto: `Como foi o serviço de ${pedido.subsegmento.nome} com ${pedido.prestador?.user.name ?? "o prestador"}? Deixe sua avaliação.`,
      link: `${clienteLink(pedidoId)}#avaliar`,
    },
  ]);
}

/** Soma dos negócios fechados no período (para o painel dos donos). */
export async function valorFechadoNoPeriodo(de: Date, ate: Date) {
  // Soma em bigint: várias linhas juntas podem passar do limite de um inteiro de 32 bits.
  const rows = await getPrisma().$queryRaw<{ total: bigint | null; quantidade: bigint }[]>`
    SELECT SUM("valor_centavos")::bigint AS "total", COUNT(*)::bigint AS "quantidade"
    FROM "reforma_facil"."negocio"
    WHERE "situacao" IN ('agendado', 'concluido')
      AND "created_at" >= ${de} AND "created_at" <= ${ate}
  `;
  const row = rows[0];
  return {
    total: Number(row?.total ?? BigInt(0)) / 100,
    quantidade: Number(row?.quantidade ?? BigInt(0)),
  };
}
