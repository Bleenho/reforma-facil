import { z } from "zod";
import { getPrisma } from "@/lib/db/prisma";
import { notify } from "@/server/avisos/avisos";
import type { SessionUser } from "@/server/auth/session";
import { fail, ok, type Result, zodError } from "@/server/result";
import { processImage } from "@/server/storage/images";
import { getStorage } from "@/server/storage/storage";
import { clienteLink, pedidoContexto, prestadorLink } from "./contexto";
import { mudarStatusParcela } from "./parcelas";

export const MAX_FOTOS_ETAPA = 6;

const descricaoInput = z
  .string()
  .trim()
  .min(3, "Conte em poucas palavras o que foi feito nesta etapa.")
  .max(500, "A descrição pode ter no máximo 500 caracteres.");
const motivoInput = z
  .string()
  .trim()
  .min(3, "Explique o que precisa ser ajustado.")
  .max(500, "O motivo pode ter no máximo 500 caracteres.");

/** Etapas do negócio de um pedido, com os ids das fotos. Só cliente e prestador do pedido e donos. */
export async function listEtapas(user: SessionUser, pedidoId: number) {
  const ctx = await pedidoContexto(user, pedidoId);
  if (!ctx || (!ctx.isCliente && !ctx.isPrestador && !ctx.isDono)) return null;
  return getPrisma().etapaObra.findMany({
    where: { negocio: { pedidoId } },
    orderBy: { createdAt: "desc" },
    include: {
      fotos: { orderBy: { id: "asc" }, select: { id: true } },
      parcela: { select: { ordem: true, tipo: true, valorCentavos: true } },
    },
  });
}

async function negocioDoPrestador(user: SessionUser, negocioId: number) {
  if (user.role !== "prestador") return null;
  const negocio = await getPrisma().negocio.findUnique({ where: { id: negocioId } });
  if (!negocio) return null;
  const ctx = await pedidoContexto(user, negocio.pedidoId);
  if (!ctx?.isPrestador) return null;
  return { negocio, ctx };
}

async function etapaDoPrestador(user: SessionUser, etapaId: number) {
  const etapa = await getPrisma().etapaObra.findUnique({
    where: { id: etapaId },
    include: { negocio: true },
  });
  if (!etapa) return null;
  const ctx = user.role === "prestador" ? await pedidoContexto(user, etapa.negocio.pedidoId) : null;
  if (!ctx?.isPrestador) return null;
  return { etapa, ctx };
}

async function etapaDoCliente(user: SessionUser, etapaId: number) {
  if (user.role !== "cliente") return null;
  const etapa = await getPrisma().etapaObra.findUnique({
    where: { id: etapaId },
    include: { negocio: true, parcela: true },
  });
  if (!etapa) return null;
  const ctx = await pedidoContexto(user, etapa.negocio.pedidoId);
  if (!ctx?.isCliente) return null;
  return { etapa, ctx };
}

async function registrarNoPedido(
  pedidoId: number,
  autorId: string,
  status: "fechado" | "concluido",
  observacao: string,
) {
  await getPrisma().pedidoHistorico.create({
    data: { pedidoId, de: status, para: status, autorId, observacao: observacao.slice(0, 300) },
  });
}

/** Prestador envia uma etapa da obra (ligada, se quiser, a uma parcela) para o cliente aprovar. */
export async function enviarEtapa(
  user: SessionUser,
  negocioId: number,
  input: { descricao: string; parcelaId?: number | null },
): Promise<Result<{ id: number }>> {
  const found = await negocioDoPrestador(user, negocioId);
  if (!found) return fail("Negócio não encontrado.");
  const { negocio, ctx } = found;
  if (negocio.situacao !== "agendado")
    return fail("Só dá para enviar etapas com o serviço agendado.");
  const descricao = descricaoInput.safeParse(input.descricao);
  if (!descricao.success) return zodError(descricao.error);
  if (input.parcelaId) {
    const parcela = await getPrisma().negocioParcela.findFirst({
      where: { id: input.parcelaId, negocioId },
      select: { status: true },
    });
    if (!parcela) return fail("Escolha uma parcela deste serviço.");
    if (parcela.status === "paga") return fail("Esta parcela já foi paga.");
  }
  const etapa = await getPrisma().etapaObra.create({
    data: {
      negocioId,
      parcelaId: input.parcelaId || null,
      descricao: descricao.data,
      autorId: user.id,
    },
    select: { id: true },
  });
  await registrarNoPedido(negocio.pedidoId, user.id, "fechado", `Etapa enviada: ${descricao.data}`);
  await notify([
    {
      destinatarioId: ctx.pedido.clienteId,
      tipo: "etapa_enviada",
      pedidoId: negocio.pedidoId,
      texto: `${user.name} enviou uma etapa da obra para você aprovar: ${descricao.data}`,
      link: clienteLink(negocio.pedidoId),
      chave: `etapa_enviada:${etapa.id}`,
    },
  ]);
  return ok(etapa);
}

/** Foto de uma etapa (privada): confere que é imagem, regrava sem metadados, guarda só a chave. */
export async function addFotoEtapa(
  prestadorUser: SessionUser,
  pedidoId: number,
  etapaId: number,
  file: Buffer,
): Promise<Result<{ id: number }>> {
  const found = await etapaDoPrestador(prestadorUser, etapaId);
  if (!found) return fail("Etapa não encontrada.");
  const { etapa } = found;
  if (etapa.negocio.pedidoId !== pedidoId) return fail("Etapa não encontrada.");
  if (etapa.situacao === "aprovada") return fail("Esta etapa já foi aprovada.");
  const prisma = getPrisma();
  const image = await processImage(file);
  if (!image) return fail("Envie uma foto (JPG, PNG ou WebP) de até 8 MB.");
  const chave = `pedidos/${pedidoId}/etapa-${etapaId}-${crypto.randomUUID()}.jpg`;
  await getStorage().put(chave, image.body, image.contentType);
  const created = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "reforma_facil"."etapa_obra" WHERE "id" = ${etapaId} FOR UPDATE`;
    const atual = await tx.etapaObra.findUnique({
      where: { id: etapaId },
      select: { situacao: true },
    });
    if (!atual || atual.situacao === "aprovada") return null;
    const count = await tx.pedidoFoto.count({ where: { etapaObraId: etapaId } });
    if (count >= MAX_FOTOS_ETAPA) return null;
    return tx.pedidoFoto.create({
      data: {
        pedidoId,
        etapa: "etapa",
        etapaObraId: etapaId,
        chave,
        contentType: image.contentType,
        tamanho: image.size,
      },
      select: { id: true },
    });
  });
  if (!created) {
    await getStorage().delete(chave);
    return fail(`No máximo ${MAX_FOTOS_ETAPA} fotos por etapa.`);
  }
  return ok(created);
}

/** Depois de um pedido de ajuste, o prestador corrige e devolve a etapa para o cliente. */
export async function reenviarEtapa(user: SessionUser, etapaId: number): Promise<Result> {
  const found = await etapaDoPrestador(user, etapaId);
  if (!found) return fail("Etapa não encontrada.");
  const { etapa, ctx } = found;
  const updated = await getPrisma().etapaObra.updateMany({
    where: { id: etapaId, situacao: "ajuste_pedido" },
    data: { situacao: "enviada", decididaEm: null, decididaPorId: null },
  });
  if (updated.count !== 1) return fail("Esta etapa não está esperando ajuste.");
  await registrarNoPedido(
    etapa.negocio.pedidoId,
    user.id,
    statusDoPedido(ctx),
    "Etapa reenviada depois do ajuste",
  );
  await notify([
    {
      destinatarioId: ctx.pedido.clienteId,
      tipo: "etapa_enviada",
      pedidoId: etapa.negocio.pedidoId,
      texto: `${user.name} ajustou e reenviou uma etapa da obra: ${etapa.descricao}`,
      link: clienteLink(etapa.negocio.pedidoId),
      chave: `etapa_enviada:${etapaId}:${Date.now()}`,
    },
  ]);
  return ok(undefined);
}

const statusDoPedido = (ctx: { pedido: { status: string } }): "fechado" | "concluido" =>
  ctx.pedido.status === "concluido" ? "concluido" : "fechado";

/**
 * Cliente aprova a etapa. Se os donos exigem aprovação no segmento e a etapa
 * está ligada a uma parcela prevista, a parcela é liberada na mesma transação.
 */
export async function aprovarEtapa(
  user: SessionUser,
  etapaId: number,
  now = new Date(),
): Promise<Result> {
  const found = await etapaDoCliente(user, etapaId);
  if (!found) return fail("Etapa não encontrada.");
  const { etapa, ctx } = found;
  const liberou = await getPrisma().$transaction(async (tx) => {
    const updated = await tx.etapaObra.updateMany({
      where: { id: etapaId, situacao: "enviada" },
      data: { situacao: "aprovada", decididaEm: now, decididaPorId: user.id, motivo: null },
    });
    if (updated.count !== 1) return null;
    if (etapa.negocio.exigeAprovacaoEtapa && etapa.parcelaId) {
      return mudarStatusParcela(tx, {
        parcelaId: etapa.parcelaId,
        de: "prevista",
        para: "liberada",
        autorId: user.id,
        observacao: "Etapa aprovada pelo cliente",
        now,
      });
    }
    return false;
  });
  if (liberou === null) return fail("Esta etapa não está esperando a sua resposta.");
  await registrarNoPedido(
    etapa.negocio.pedidoId,
    user.id,
    statusDoPedido(ctx),
    `Etapa aprovada: ${etapa.descricao}`,
  );
  const prestadorUserId = ctx.pedido.prestador?.userId;
  if (prestadorUserId) {
    await notify([
      {
        destinatarioId: prestadorUserId,
        tipo: "etapa_aprovada",
        pedidoId: etapa.negocio.pedidoId,
        texto: `O cliente aprovou a etapa: ${etapa.descricao}${liberou ? " A parcela foi liberada." : ""}`,
        link: prestadorLink(etapa.negocio.pedidoId),
        chave: `etapa_aprovada:${etapaId}`,
      },
      ...(liberou
        ? [
            {
              destinatarioId: prestadorUserId,
              tipo: "parcela_liberada" as const,
              pedidoId: etapa.negocio.pedidoId,
              texto: `Parcela liberada no pedido #${etapa.negocio.pedidoId} depois da aprovação da etapa.`,
              link: prestadorLink(etapa.negocio.pedidoId),
              chave: `parcela_liberada:${etapa.parcelaId}`,
            },
          ]
        : []),
    ]);
  }
  return ok(undefined);
}

/** Cliente pede ajuste (com motivo): a etapa volta para o prestador. */
export async function pedirAjusteEtapa(
  user: SessionUser,
  etapaId: number,
  motivo: string,
  now = new Date(),
): Promise<Result> {
  const found = await etapaDoCliente(user, etapaId);
  if (!found) return fail("Etapa não encontrada.");
  const { etapa, ctx } = found;
  const parsed = motivoInput.safeParse(motivo);
  if (!parsed.success) return zodError(parsed.error);
  const updated = await getPrisma().etapaObra.updateMany({
    where: { id: etapaId, situacao: "enviada" },
    data: {
      situacao: "ajuste_pedido",
      motivo: parsed.data,
      decididaEm: now,
      decididaPorId: user.id,
    },
  });
  if (updated.count !== 1) return fail("Esta etapa não está esperando a sua resposta.");
  await registrarNoPedido(
    etapa.negocio.pedidoId,
    user.id,
    statusDoPedido(ctx),
    `Ajuste pedido na etapa "${etapa.descricao}": ${parsed.data}`,
  );
  const prestadorUserId = ctx.pedido.prestador?.userId;
  if (prestadorUserId) {
    await notify([
      {
        destinatarioId: prestadorUserId,
        tipo: "etapa_ajuste",
        pedidoId: etapa.negocio.pedidoId,
        texto: `O cliente pediu um ajuste na etapa "${etapa.descricao}": ${parsed.data}`,
        link: prestadorLink(etapa.negocio.pedidoId),
        chave: `etapa_ajuste:${etapaId}:${now.getTime()}`,
      },
    ]);
  }
  return ok(undefined);
}
