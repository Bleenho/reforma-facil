import { z } from "zod";
import { getPrisma } from "@/lib/db/prisma";
import { markReadByTipo, notify } from "@/server/avisos/avisos";
import type { SessionUser } from "@/server/auth/session";
import { prestadorIdOf } from "@/server/pedidos/acesso";
import { consumeRateLimit } from "@/server/rate-limit";
import { fail, isUniqueViolation, ok, type Result, zodError } from "@/server/result";

export const PERFIL_PAGE_SIZE = 10;

const avaliacaoInput = z.object({
  nota: z
    .number()
    .int("Escolha de 1 a 5 estrelas.")
    .min(1, "Escolha de 1 a 5 estrelas.")
    .max(5, "Escolha de 1 a 5 estrelas."),
  comentario: z
    .string()
    .trim()
    .max(1000, "O comentário pode ter no máximo 1000 caracteres.")
    .transform((v) => (v === "" ? null : v))
    .optional(),
});

const textoResposta = z
  .string()
  .trim()
  .min(2, "Escreva a resposta.")
  .max(1000, "A resposta pode ter no máximo 1000 caracteres.");

/** Só o primeiro nome do autor (nada de contato). */
export const firstName = (name: string) => name.trim().split(/\s+/)[0] ?? "Cliente";

/** O cliente avalia o serviço concluído do próprio pedido (uma vez). */
export async function avaliarServico(
  user: SessionUser,
  pedidoId: number,
  input: { nota: number; comentario?: string },
): Promise<Result> {
  if (user.role !== "cliente") return fail("Só o cliente avalia o serviço.");
  const parsed = avaliacaoInput.safeParse(input);
  if (!parsed.success) return zodError(parsed.error);
  const pedido = await getPrisma().pedidoOrcamento.findFirst({
    where: { id: pedidoId, clienteId: user.id },
    select: {
      status: true,
      negocio: {
        select: {
          id: true,
          situacao: true,
          prestadorId: true,
          prestador: { select: { userId: true } },
        },
      },
    },
  });
  if (!pedido) return fail("Pedido não encontrado.");
  if (pedido.status !== "concluido" || pedido.negocio?.situacao !== "concluido") {
    return fail("Só dá para avaliar depois que o serviço for concluído.");
  }
  try {
    await getPrisma().avaliacao.create({
      data: {
        negocioId: pedido.negocio.id,
        prestadorId: pedido.negocio.prestadorId,
        clienteId: user.id,
        nota: parsed.data.nota,
        comentario: parsed.data.comentario ?? null,
      },
    });
  } catch (error) {
    if (isUniqueViolation(error)) return fail("Você já avaliou este serviço.");
    throw error;
  }
  // O pedido de avaliação some da lista de não lidos.
  await markReadByTipo(user.id, pedidoId, ["pedir_avaliacao", "lembrete_avaliacao"]);
  await notify([
    {
      destinatarioId: pedido.negocio.prestador.userId,
      tipo: "nova_avaliacao",
      pedidoId,
      chave: `nova_avaliacao:${pedidoId}`,
      texto: `Você recebeu uma avaliação de ${parsed.data.nota} estrela(s) no pedido #${pedidoId}.`,
      link: `/prestador/pedidos/${pedidoId}`,
    },
  ]);
  return ok(undefined);
}

/** O prestador avaliado responde uma vez (restrição única no banco, vale em paralelo). */
export async function responderAvaliacao(
  user: SessionUser,
  avaliacaoId: number,
  texto: string,
): Promise<Result> {
  const prestadorId = await prestadorIdOf(user);
  if (!prestadorId) return fail("Só o prestador avaliado responde.");
  const parsed = textoResposta.safeParse(texto);
  if (!parsed.success) return fail(parsed.error.issues[0]!.message);
  const avaliacao = await getPrisma().avaliacao.findUnique({
    where: { id: avaliacaoId },
    select: { prestadorId: true },
  });
  if (!avaliacao || avaliacao.prestadorId !== prestadorId) return fail("Avaliação não encontrada.");
  if (!(await consumeRateLimit(`resposta:user:${user.id}`, 20, 60 * 60 * 1000))) {
    return fail("Muitas respostas em pouco tempo. Espere um pouco.");
  }
  try {
    await getPrisma().respostaAvaliacao.create({
      data: { avaliacaoId, autorId: user.id, texto: parsed.data },
    });
    return ok(undefined);
  } catch (error) {
    if (isUniqueViolation(error)) return fail("Você já respondeu esta avaliação.");
    throw error;
  }
}

/** Avaliação de um pedido (para cliente, prestador do pedido e donos). */
export async function avaliacaoDoPedido(pedidoId: number) {
  return getPrisma().avaliacao.findFirst({
    where: { negocio: { pedidoId } },
    select: {
      id: true,
      nota: true,
      comentario: true,
      visivel: true,
      createdAt: true,
      prestadorId: true,
      resposta: { select: { texto: true, createdAt: true } },
    },
  });
}

/**
 * Resumo público (para quem está logado) do prestador: média e quantidade só
 * das visíveis, e comentários visíveis do mais recente, paginados. Do autor,
 * só o primeiro nome e a data.
 */
export async function resumoPrestador(prestadorId: number, page = 1) {
  const prisma = getPrisma();
  const where = { prestadorId, visivel: true };
  const safePage = Math.max(1, Math.min(page, 500));
  const [agg, items] = await Promise.all([
    prisma.avaliacao.aggregate({ where, _avg: { nota: true }, _count: { _all: true } }),
    prisma.avaliacao.findMany({
      where,
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (safePage - 1) * PERFIL_PAGE_SIZE,
      take: PERFIL_PAGE_SIZE,
      select: {
        id: true,
        nota: true,
        comentario: true,
        createdAt: true,
        cliente: { select: { name: true } },
        resposta: { select: { texto: true, createdAt: true } },
      },
    }),
  ]);
  const total = agg._count._all;
  return {
    media: total > 0 ? Math.round((agg._avg.nota ?? 0) * 10) / 10 : null,
    total,
    page: safePage,
    pages: Math.max(1, Math.ceil(total / PERFIL_PAGE_SIZE)),
    items: items.map(({ cliente, ...a }) => ({ ...a, autor: firstName(cliente.name) })),
  };
}

// ---------------------------- Moderação (donos) ----------------------------

const motivoInput = z.string().trim().min(3, "Informe o motivo.").max(300, "Motivo muito longo.");

export async function listarParaModeracao(
  filtro: "todas" | "visiveis" | "ocultas" = "todas",
  prestadorId?: number,
) {
  return getPrisma().avaliacao.findMany({
    where: {
      ...(filtro === "visiveis"
        ? { visivel: true }
        : filtro === "ocultas"
          ? { visivel: false }
          : {}),
      ...(prestadorId ? { prestadorId } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      nota: true,
      comentario: true,
      visivel: true,
      createdAt: true,
      cliente: { select: { name: true } },
      prestador: { select: { id: true, user: { select: { name: true } } } },
      negocio: { select: { pedidoId: true } },
      resposta: { select: { texto: true } },
      moderacoes: {
        orderBy: { createdAt: "desc" },
        select: { acao: true, motivo: true, createdAt: true, dono: { select: { name: true } } },
      },
    },
  });
}

/** Dono oculta ou reexibe um comentário, com motivo obrigatório (fica registrado). */
export async function moderarAvaliacao(
  user: SessionUser,
  avaliacaoId: number,
  acao: "ocultar" | "reexibir",
  motivo: string,
): Promise<Result> {
  if (user.role !== "dono") return fail("Só os donos moderam comentários.");
  const parsed = motivoInput.safeParse(motivo);
  if (!parsed.success) return fail(parsed.error.issues[0]!.message);
  const visivel = acao === "reexibir";
  const done = await getPrisma().$transaction(async (tx) => {
    const updated = await tx.avaliacao.updateMany({
      where: { id: avaliacaoId, visivel: !visivel },
      data: { visivel },
    });
    if (updated.count !== 1) return false;
    await tx.moderacaoAvaliacao.create({
      data: { avaliacaoId, donoId: user.id, acao, motivo: parsed.data },
    });
    return true;
  });
  return done
    ? ok(undefined)
    : fail(visivel ? "Este comentário já está visível." : "Este comentário já está oculto.");
}

// ---------------------------- Lembrete ----------------------------

export function lembreteDias(): number {
  const n = Number(process.env.AVALIACAO_LEMBRETE_DIAS ?? "3");
  return Number.isFinite(n) && n >= 1 && n <= 60 ? Math.round(n) : 3;
}

/**
 * Um lembrete por serviço concluído sem avaliação depois de N dias. Rodar
 * várias vezes não duplica (chave única do aviso).
 */
export async function enviarLembretesAvaliacao(now = new Date(), dias = lembreteDias()) {
  const limite = new Date(now.getTime() - dias * 24 * 60 * 60 * 1000);
  const pendentes = await getPrisma().negocio.findMany({
    where: { situacao: "concluido", confirmadoPeloClienteEm: { lte: limite }, avaliacao: null },
    select: {
      pedidoId: true,
      pedido: { select: { clienteId: true, subsegmento: { select: { nome: true } } } },
    },
    take: 500,
  });
  const ids = await notify(
    pendentes.map((n) => ({
      destinatarioId: n.pedido.clienteId,
      tipo: "lembrete_avaliacao" as const,
      pedidoId: n.pedidoId,
      chave: `lembrete_avaliacao:${n.pedidoId}`,
      texto: `Lembrete: conte como foi o serviço de ${n.pedido.subsegmento.nome}. Sua avaliação ajuda outros clientes.`,
      link: `/cliente/pedidos/${n.pedidoId}#avaliar`,
    })),
  );
  return ids.length;
}
