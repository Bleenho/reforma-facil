import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db/prisma";
import { notify } from "@/server/avisos/avisos";
import type { SessionUser } from "@/server/auth/session";
import { consumeRateLimit } from "@/server/rate-limit";
import { fail, ok, type Result } from "@/server/result";
import { canViewPedido, prestadorIdOf } from "./acesso";
import { CANCELAVEL_PELO_CLIENTE, EM_ANDAMENTO, transition } from "./status";

export const PEDIDO_JA_PEGO = "Esse pedido já foi pego por outro prestador.";
export const PEGAR_POR_HORA = 20;
export const MAX_EM_ANDAMENTO = 15;
const MENSAGENS_POR_MINUTO = 20;
const DAY_MS = 24 * 60 * 60 * 1000;
const EMAIL_MENSAGEM_JANELA_MS = 15 * 60 * 1000;

const clienteLink = (id: number) => `/cliente/pedidos/${id}`;
const prestadorLink = (id: number) => `/prestador/pedidos/${id}`;

async function pedidoInfo(pedidoId: number) {
  return getPrisma().pedidoOrcamento.findUnique({
    where: { id: pedidoId },
    select: {
      id: true,
      clienteId: true,
      status: true,
      prestadorId: true,
      subsegmentoId: true,
      cidadeId: true,
      bairro: true,
      subsegmento: { select: { nome: true } },
      cidade: { select: { nome: true } },
      prestador: { select: { userId: true, user: { select: { name: true } } } },
    },
  });
}

/** Avisa os prestadores ativos do subsegmento e da cidade de um pedido novo (sem repetir). */
export async function notifyPrestadoresPedidoNovo(pedidoId: number) {
  const pedido = await pedidoInfo(pedidoId);
  if (!pedido || pedido.status !== "aberto") return 0;
  const prestadores = await getPrisma().prestador.findMany({
    where: {
      user: { active: true },
      subsegmentos: { some: { subsegmentoId: pedido.subsegmentoId } },
      cidades: { some: { cidadeId: pedido.cidadeId } },
    },
    select: { userId: true },
  });
  const ids = await notify(
    prestadores.map((p) => ({
      destinatarioId: p.userId,
      tipo: "pedido_novo" as const,
      pedidoId,
      texto: `Pedido novo de ${pedido.subsegmento.nome} em ${pedido.bairro}, ${pedido.cidade.nome}.`,
      link: prestadorLink(pedidoId),
      chave: `pedido_novo:${pedidoId}:${p.userId}`,
    })),
  );
  return ids.length;
}

/**
 * Prestador pega o pedido. Atômico: só um prestador consegue (a condição
 * "ainda sem prestador e aberto" está no próprio UPDATE); o outro recebe
 * "já foi pego". Só pedido do subsegmento e da cidade que ele atende.
 */
export async function pegarPedido(user: SessionUser, pedidoId: number): Promise<Result> {
  const prestadorId = await prestadorIdOf(user);
  if (!prestadorId) return fail("Só prestadores ativos pegam pedidos.");
  const prisma = getPrisma();
  if (!(await consumeRateLimit(`pegar:user:${user.id}`, PEGAR_POR_HORA, 60 * 60 * 1000))) {
    return fail("Você pegou muitos pedidos em pouco tempo. Espere um pouco.");
  }
  const emAndamento = await prisma.pedidoOrcamento.count({
    where: { prestadorId, status: { in: [...EM_ANDAMENTO] } },
  });
  if (emAndamento >= MAX_EM_ANDAMENTO) {
    return fail(
      `Você já tem ${MAX_EM_ANDAMENTO} pedidos em andamento. Finalize ou solte algum antes de pegar outro.`,
    );
  }
  // Quem soltou um pedido não pega o mesmo de novo (evita pegar e soltar para ver contatos).
  const soltouAntes = await prisma.pedidoHistorico.count({
    where: { pedidoId, autorId: user.id, para: "aberto", de: { in: [...EM_ANDAMENTO] } },
  });
  if (soltouAntes > 0) return fail("Você já soltou este pedido antes e não pode pegá-lo de novo.");
  // O cliente recusou o orçamento deste prestador: a negociação com ele acabou.
  const recusado = await prisma.orcamento.count({
    where: { pedidoId, prestadorId, situacao: "recusado" },
  });
  if (recusado > 0) return fail("O cliente encerrou a negociação com você neste pedido.");
  const done = await prisma.$transaction((tx) =>
    transition(tx, {
      pedidoId,
      from: "aberto",
      to: "pego",
      autorId: user.id,
      where: {
        prestadorId: null,
        subsegmento: {
          ativo: true,
          segmento: { ativo: true },
          prestadores: { some: { prestadorId } },
        },
        cidade: { prestadores: { some: { prestadorId } } },
      },
      data: { prestadorId, pegoEm: new Date() },
    }),
  );
  if (!done) {
    const pedido = await pedidoInfo(pedidoId);
    if (!pedido) return fail("Pedido não encontrado.");
    return fail(pedido.prestadorId ? PEDIDO_JA_PEGO : "Esse pedido não está disponível para você.");
  }
  const pedido = await pedidoInfo(pedidoId);
  if (pedido) {
    await notify([
      {
        destinatarioId: pedido.clienteId,
        tipo: "pedido_pego",
        pedidoId,
        chave: `pedido_pego:${pedidoId}:${user.id}`,
        texto: `${user.name} pegou seu pedido de ${pedido.subsegmento.nome} e vai falar com você pelo chat.`,
        link: clienteLink(pedidoId),
      },
    ]);
  }
  return ok(undefined);
}

/** Ao sair o prestador (soltar, recusa, cancelamento): visita e orçamentos abertos deixam de valer. */
async function encerrarNegociacaoAberta(tx: Prisma.TransactionClient, pedidoId: number) {
  const now = new Date();
  await tx.visitaTecnica.updateMany({
    where: { pedidoId, situacao: { in: ["proposta", "confirmada"] } },
    data: { situacao: "cancelada", respondidaEm: now },
  });
  await tx.rodadaNegociacao.updateMany({
    where: { orcamento: { pedidoId }, situacao: "pendente" },
    data: { situacao: "recusada", respondidaEm: now },
  });
  await tx.orcamento.updateMany({
    where: { pedidoId, situacao: { in: ["enviado", "em_negociacao"] } },
    data: { situacao: "substituido" },
  });
}
/** O prestador que pegou desiste: o pedido volta para a fila e o cliente é avisado. */
export async function soltarPedido(user: SessionUser, pedidoId: number): Promise<Result> {
  const prestadorId = await prestadorIdOf(user);
  if (!prestadorId) return fail("Só prestadores ativos.");
  const done = await getPrisma().$transaction(async (tx) => {
    const moved = await transition(tx, {
      pedidoId,
      from: EM_ANDAMENTO,
      to: "aberto",
      autorId: user.id,
      observacao: "Prestador soltou o pedido",
      where: { prestadorId },
      data: { prestadorId: null, pegoEm: null },
    });
    if (moved) await encerrarNegociacaoAberta(tx, pedidoId);
    return moved;
  });
  if (!done) return fail("Você não pode soltar este pedido.");
  const pedido = await pedidoInfo(pedidoId);
  if (pedido) {
    await notify([
      {
        destinatarioId: pedido.clienteId,
        tipo: "pedido_solto",
        pedidoId,
        chave: `pedido_solto:${pedidoId}:${user.id}`,
        texto: `O prestador não vai poder atender seu pedido de ${pedido.subsegmento.nome}. Ele voltou para a fila e outro prestador pode pegar.`,
        link: clienteLink(pedidoId),
      },
    ]);
    await notifyPrestadoresPedidoNovoDeNovo(pedidoId, prestadorId);
  }
  return ok(undefined);
}

/** Pedido voltou para a fila: avisa de novo os prestadores (menos quem soltou). */
export async function notifyPrestadoresPedidoNovoDeNovo(
  pedidoId: number,
  exceptPrestadorId: number,
) {
  const pedido = await pedidoInfo(pedidoId);
  if (!pedido) return;
  const prestadores = await getPrisma().prestador.findMany({
    where: {
      id: { not: exceptPrestadorId },
      user: { active: true },
      subsegmentos: { some: { subsegmentoId: pedido.subsegmentoId } },
      cidades: { some: { cidadeId: pedido.cidadeId } },
    },
    select: { userId: true },
  });
  await notify(
    prestadores.map((p) => ({
      destinatarioId: p.userId,
      tipo: "pedido_novo" as const,
      pedidoId,
      texto: `Pedido de ${pedido.subsegmento.nome} em ${pedido.bairro}, ${pedido.cidade.nome} está disponível de novo.`,
      link: prestadorLink(pedidoId),
      email: false,
      chave: `pedido_novo_de_novo:${pedidoId}:${p.userId}:${Math.floor(Date.now() / DAY_MS)}`,
    })),
  );
}

/** O cliente cancela o próprio pedido (até o fechamento). O prestador, se houver, é avisado. */
/**
 * A equipe (donos) cancela um pedido em qualquer ponto antes da conclusão,
 * com motivo obrigatório (ex.: pedido falso, problema com o serviço).
 * Cliente e prestador (se houver) são avisados.
 */
export async function cancelarPedidoPelaEquipe(
  user: SessionUser,
  pedidoId: number,
  motivo: string,
): Promise<Result> {
  if (user.role !== "dono") return fail("Só os donos cancelam por aqui.");
  const texto = motivo.trim();
  if (texto.length < 3) return fail("Informe o motivo.");
  const before = await pedidoInfo(pedidoId);
  if (!before) return fail("Pedido não encontrado.");
  const done = await getPrisma().$transaction(async (tx) => {
    const moved = await transition(tx, {
      pedidoId,
      from: [...CANCELAVEL_PELO_CLIENTE, "fechado"],
      to: "cancelado",
      autorId: user.id,
      observacao: `Cancelado pela equipe: ${texto.slice(0, 250)}`,
    });
    if (moved) {
      await encerrarNegociacaoAberta(tx, pedidoId);
      await tx.negocio.updateMany({
        where: { pedidoId, situacao: "agendado" },
        data: { situacao: "cancelado" },
      });
    }
    return moved;
  });
  if (!done) return fail("Este pedido não pode mais ser cancelado.");
  const texto_aviso = `A equipe Reforma Rápida Brasil cancelou o pedido #${pedidoId} (${before.subsegmento.nome}). Motivo: ${texto.slice(0, 150)}`;
  await notify([
    {
      destinatarioId: before.clienteId,
      tipo: "pedido_cancelado",
      pedidoId,
      texto: texto_aviso,
      link: clienteLink(pedidoId),
    },
    ...(before.prestador
      ? [
          {
            destinatarioId: before.prestador.userId,
            tipo: "pedido_cancelado" as const,
            pedidoId,
            texto: texto_aviso,
            link: prestadorLink(pedidoId),
          },
        ]
      : []),
  ]);
  return ok(undefined);
}

export async function cancelarPedido(
  user: SessionUser,
  pedidoId: number,
  motivo?: string,
): Promise<Result> {
  if (user.role !== "cliente") return fail("Só o cliente cancela o pedido.");
  const before = await pedidoInfo(pedidoId);
  if (!before || before.clienteId !== user.id) return fail("Pedido não encontrado.");
  const done = await getPrisma().$transaction(async (tx) => {
    const moved = await transition(tx, {
      pedidoId,
      from: CANCELAVEL_PELO_CLIENTE,
      to: "cancelado",
      autorId: user.id,
      observacao: motivo?.trim()
        ? `Cancelado pelo cliente: ${motivo.trim()}`
        : "Cancelado pelo cliente",
      where: { clienteId: user.id },
    });
    if (moved) await encerrarNegociacaoAberta(tx, pedidoId);
    return moved;
  });
  if (!done) return fail("Este pedido não pode mais ser cancelado por aqui.");
  if (before.prestador) {
    await notify([
      {
        destinatarioId: before.prestador.userId,
        tipo: "pedido_cancelado",
        pedidoId,
        texto: `O cliente cancelou o pedido de ${before.subsegmento.nome} em ${before.bairro}.`,
        link: prestadorLink(pedidoId),
      },
    ]);
  }
  return ok(undefined);
}

// ---------------------------- Chat ----------------------------

const textoMensagem = z
  .string()
  .trim()
  .min(1, "Escreva a mensagem.")
  .max(1000, "A mensagem pode ter no máximo 1000 caracteres.");

/**
 * Quem participa do chat: o cliente do pedido, o prestador que pegou (pedido
 * em andamento ou depois) e os donos. Só depois que um prestador pegou.
 */
export async function chatAccess(user: SessionUser, pedidoId: number) {
  const pedido = await getPrisma().pedidoOrcamento.findUnique({
    where: { id: pedidoId },
    select: {
      clienteId: true,
      prestadorId: true,
      status: true,
      pegoEm: true,
      prestador: { select: { userId: true } },
    },
  });
  if (!pedido) return { canRead: false, canWrite: false, pedido: null };
  const isCliente = user.role === "cliente" && pedido.clienteId === user.id;
  const isPrestador = user.role === "prestador" && pedido.prestador?.userId === user.id;
  const isDono = user.role === "dono";
  const canRead = isCliente || isPrestador || isDono;
  const canWrite = canRead && pedido.prestadorId !== null && pedido.status !== "cancelado";
  return { canRead, canWrite, pedido };
}

export async function listMensagens(user: SessionUser, pedidoId: number) {
  const access = await chatAccess(user, pedidoId);
  if (!access.canRead || !access.pedido) return null;
  // O prestador atual não lê a conversa de um prestador anterior (só desde que pegou).
  const since =
    user.role === "prestador" && access.pedido.pegoEm ? access.pedido.pegoEm : undefined;
  return getPrisma().mensagem.findMany({
    where: { pedidoId, ...(since ? { createdAt: { gte: since } } : {}) },
    orderBy: { createdAt: "asc" },
    take: 500,
    select: {
      id: true,
      texto: true,
      createdAt: true,
      autorId: true,
      autor: { select: { name: true, role: true } },
    },
  });
}

export async function enviarMensagem(
  user: SessionUser,
  pedidoId: number,
  texto: string,
): Promise<Result> {
  const parsed = textoMensagem.safeParse(texto);
  if (!parsed.success) return fail(parsed.error.issues[0]!.message);
  const access = await chatAccess(user, pedidoId);
  if (!access.canRead || !access.pedido) return fail("Pedido não encontrado.");
  if (!access.canWrite) return fail("O chat abre depois que um prestador pega o pedido.");
  if (!(await consumeRateLimit(`chat:user:${user.id}`, MENSAGENS_POR_MINUTO, 60 * 1000))) {
    return fail("Muitas mensagens em pouco tempo. Espere um pouco.");
  }
  const prisma = getPrisma();
  await prisma.mensagem.create({ data: { pedidoId, autorId: user.id, texto: parsed.data } });

  // Avisa o outro lado (quem envia não é avisado): no máximo 1 aviso (e 1 e-mail)
  // a cada 15 minutos por conversa. A chave única do banco garante isso, mesmo em paralelo.
  const janela = Math.floor(Date.now() / EMAIL_MENSAGEM_JANELA_MS);
  const clienteId = access.pedido.clienteId;
  const destinatarios = [clienteId, access.pedido.prestador?.userId].filter(
    (id): id is string => Boolean(id) && id !== user.id,
  );
  await notify(
    destinatarios.map((destinatarioId) => ({
      destinatarioId,
      tipo: "mensagem" as const,
      pedidoId,
      chave: `mensagem:${pedidoId}:${destinatarioId}:${janela}`,
      texto: `Nova mensagem de ${user.name} no pedido #${pedidoId}.`,
      link: destinatarioId === clienteId ? clienteLink(pedidoId) : prestadorLink(pedidoId),
    })),
  );
  return ok(undefined);
}

// ---------------------------- Histórico ----------------------------

const ROLE_NAME: Record<string, string> = {
  cliente: "Cliente",
  prestador: "Prestador",
  dono: "Equipe",
};

export async function listHistorico(user: SessionUser, pedidoId: number) {
  if (!(await canViewPedido(user, pedidoId)) && !(await chatAccess(user, pedidoId)).canRead)
    return null;
  const rows = await getPrisma().pedidoHistorico.findMany({
    where: { pedidoId },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      de: true,
      para: true,
      observacao: true,
      createdAt: true,
      autorId: true,
      autor: { select: { name: true, role: true } },
    },
  });
  // Donos e cliente veem os nomes. O prestador vê o próprio nome, o da equipe e o do
  // cliente só se o pedido é dele; os demais aparecem só pelo papel.
  let mine = false;
  if (user.role === "prestador") {
    const prestadorId = await prestadorIdOf(user);
    const pedido = await getPrisma().pedidoOrcamento.findUnique({
      where: { id: pedidoId },
      select: { prestadorId: true },
    });
    mine = Boolean(prestadorId) && pedido?.prestadorId === prestadorId;
  }
  return rows.map(({ autorId, ...h }) => {
    if (user.role !== "prestador") return h;
    const canSeeName =
      autorId === user.id || h.autor.role === "dono" || (mine && h.autor.role === "cliente");
    return canSeeName
      ? h
      : { ...h, autor: { name: ROLE_NAME[h.autor.role] ?? "Usuário", role: h.autor.role } };
  });
}
