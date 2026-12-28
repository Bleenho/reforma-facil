import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import type { TipoResposta } from "@/generated/prisma/enums";
import { getPrisma } from "@/lib/db/prisma";
import { consumeRateLimit } from "@/server/rate-limit";
import { processImage } from "@/server/storage/images";
import { notifyPrestadoresPedidoNovo } from "./fluxo";
import { getStorage } from "@/server/storage/storage";
import { fail, ok, type Result, zodError } from "@/server/result";

export const MAX_FOTOS = 6;
export const PEDIDOS_POR_HORA = 10;

const PRAZOS = ["urgente", "uma_semana", "um_mes", "sem_pressa"] as const;

export const pedidoInput = z.object({
  subsegmentoId: z.number().int().positive(),
  cidadeId: z.number({ message: "Escolha a cidade." }).int().positive("Escolha a cidade."),
  bairro: z
    .string()
    .trim()
    .min(2, "Informe o bairro.")
    .max(80, "Bairro muito longo.")
    .refine((v) => !/https?:|www\.|\.com|[<>]/i.test(v), "Informe só o nome do bairro."),
  descricao: z
    .string()
    .trim()
    .min(10, "Conte um pouco mais sobre o serviço (pelo menos 10 letras).")
    .max(2000, "A descrição pode ter no máximo 2000 caracteres."),
  prazo: z.enum(PRAZOS, { message: "Escolha o prazo desejado." }),
  respostas: z.record(z.string(), z.string().max(2000)).default({}),
});
export type PedidoInput = z.input<typeof pedidoInput>;

/** Confere a resposta conforme o tipo da pergunta. Devolve o valor limpo ou um erro. */
function checkAnswer(
  pergunta: { texto: string; tipo: TipoResposta; obrigatoria: boolean; opcoes: string[] },
  raw: string | undefined,
): { value: string | null } | { error: string } {
  const value = (raw ?? "").trim();
  if (!value) {
    return pergunta.obrigatoria ? { error: `Responda: ${pergunta.texto}` } : { value: null };
  }
  switch (pergunta.tipo) {
    case "texto_curto":
      return value.length <= 200 ? { value } : { error: `Resposta muito longa: ${pergunta.texto}` };
    case "texto_longo":
      return value.length <= 1000
        ? { value }
        : { error: `Resposta muito longa: ${pergunta.texto}` };
    case "numero": {
      const n = Number(value.replace(",", "."));
      return Number.isFinite(n) && n >= 0 && n < 1e9 && value.length <= 20
        ? { value: String(n) }
        : { error: `Informe um número: ${pergunta.texto}` };
    }
    case "sim_nao":
      return value === "sim" || value === "nao"
        ? { value }
        : { error: `Responda sim ou não: ${pergunta.texto}` };
    case "opcoes":
      return pergunta.opcoes.includes(value)
        ? { value }
        : { error: `Escolha uma opção: ${pergunta.texto}` };
  }
}

export type PedidoValidado = {
  subsegmentoId: number;
  cidadeId: number;
  bairro: string;
  descricao: string;
  prazo: (typeof PRAZOS)[number];
  respostas: { perguntaId: number; valor: string }[];
};

/**
 * Valida subsegmento e cidade, e as respostas contra as perguntas ativas
 * daquele subsegmento. Não grava nada: serve ao pedido do cliente logado e ao
 * cadastro com pedido (que valida antes de criar a conta).
 */
export async function validarPedido(input: PedidoInput): Promise<Result<PedidoValidado>> {
  const parsed = pedidoInput.safeParse(input);
  if (!parsed.success) return zodError(parsed.error);
  const data = parsed.data;
  const prisma = getPrisma();

  const [sub, cidade, perguntas] = await Promise.all([
    prisma.subsegmento.findFirst({
      where: { id: data.subsegmentoId, ativo: true, segmento: { ativo: true } },
      select: { id: true },
    }),
    prisma.cidade.findUnique({ where: { id: data.cidadeId }, select: { id: true } }),
    prisma.pergunta.findMany({
      where: { subsegmentoId: data.subsegmentoId, ativa: true },
      select: { id: true, texto: true, tipo: true, obrigatoria: true, opcoes: true },
    }),
  ]);
  if (!sub) return fail("Esse serviço não está disponível.");
  if (!cidade) return fail("Escolha a cidade.");

  const known = new Set(perguntas.map((p) => String(p.id)));
  if (Object.keys(data.respostas).some((id) => !known.has(id))) {
    return fail("Há respostas para perguntas que não são deste serviço.");
  }
  const respostas: { perguntaId: number; valor: string }[] = [];
  for (const pergunta of perguntas) {
    const checked = checkAnswer(pergunta, data.respostas[String(pergunta.id)]);
    if ("error" in checked) return fail(checked.error);
    if (checked.value !== null) respostas.push({ perguntaId: pergunta.id, valor: checked.value });
  }
  return ok({
    subsegmentoId: data.subsegmentoId,
    cidadeId: data.cidadeId,
    bairro: data.bairro,
    descricao: data.descricao,
    prazo: data.prazo,
    respostas,
  });
}

/**
 * Cria o pedido (com respostas e histórico) dentro de uma transação de quem
 * chama. Se houver rascunho, move as fotos dele para o pedido (até ${MAX_FOTOS})
 * e apaga o rascunho. Avisar os prestadores só DEPOIS do commit.
 */
export async function criarPedidoTx(
  tx: Prisma.TransactionClient,
  clienteId: string,
  dados: PedidoValidado,
  rascunhoId?: string | null,
): Promise<{ id: number }> {
  const pedido = await tx.pedidoOrcamento.create({
    data: {
      clienteId,
      subsegmentoId: dados.subsegmentoId,
      cidadeId: dados.cidadeId,
      bairro: dados.bairro,
      descricao: dados.descricao,
      prazo: dados.prazo,
      respostas: { create: dados.respostas },
      historico: { create: { de: null, para: "aberto", autorId: clienteId } },
    },
    select: { id: true },
  });
  if (rascunhoId) {
    const fotos = await tx.rascunhoFoto.findMany({
      where: { rascunhoId },
      orderBy: { id: "asc" },
      take: MAX_FOTOS,
    });
    if (fotos.length > 0) {
      await tx.pedidoFoto.createMany({
        data: fotos.map((f) => ({
          pedidoId: pedido.id,
          chave: f.chave,
          etapa: "pedido" as const,
          contentType: f.contentType,
          tamanho: f.tamanho,
        })),
      });
    }
    // As fotos que passaram do limite (não deve acontecer) ficam órfãs no rascunho vencido.
    await tx.rascunhoFoto.deleteMany({ where: { rascunhoId, id: { in: fotos.map((f) => f.id) } } });
    await tx.rascunhoPedido.deleteMany({ where: { id: rascunhoId } });
  }
  return pedido;
}

/**
 * Cria o pedido do cliente logado (id sempre da sessão), com as fotos do
 * rascunho do navegador, se houver.
 */
export async function createPedido(
  clienteId: string,
  input: PedidoInput,
  options: { rascunhoId?: string | null } = {},
): Promise<Result<{ id: number }>> {
  const parsed = await validarPedido(input);
  if (!parsed.ok) return parsed;
  if (!(await consumeRateLimit(`pedido:user:${clienteId}`, PEDIDOS_POR_HORA, 60 * 60 * 1000))) {
    return fail("Você fez muitos pedidos em pouco tempo. Espere um pouco e tente de novo.");
  }
  const pedido = await getPrisma().$transaction((tx) =>
    criarPedidoTx(tx, clienteId, parsed.data, options.rascunhoId),
  );
  await notifyPrestadoresPedidoNovo(pedido.id);
  return ok(pedido);
}

/**
 * Foto enviada pelo cliente para o próprio pedido (ainda aberto). Regravada
 * em JPEG sem metadados e guardada no armazenamento privado; só a chave vai
 * para o banco.
 */
export async function addFotoPedido(
  clienteId: string,
  pedidoId: number,
  file: Buffer,
): Promise<Result<{ id: number }>> {
  const prisma = getPrisma();
  const pedido = await prisma.pedidoOrcamento.findFirst({
    where: { id: pedidoId, clienteId },
    select: {
      id: true,
      status: true,
      _count: { select: { fotos: { where: { etapa: "pedido" } } } },
    },
  });
  if (!pedido) return fail("Pedido não encontrado.");
  if (pedido.status !== "aberto")
    return fail("Só dá para enviar fotos enquanto o pedido está aberto.");
  if (pedido._count.fotos >= MAX_FOTOS) return fail(`No máximo ${MAX_FOTOS} fotos por pedido.`);

  const image = await processImage(file);
  if (!image) return fail("Envie uma foto (JPG, PNG ou WebP) de até 8 MB.");

  const chave = `pedidos/${pedidoId}/${crypto.randomUUID()}.jpg`;
  await getStorage().put(chave, image.body, image.contentType);
  // Conta de novo dentro do insert para não passar do limite com envios em paralelo.
  const created = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "reforma_facil"."pedido_orcamento" WHERE "id" = ${pedidoId} FOR UPDATE`;
    const count = await tx.pedidoFoto.count({ where: { pedidoId, etapa: "pedido" } });
    if (count >= MAX_FOTOS) return null;
    return tx.pedidoFoto.create({
      data: { pedidoId, chave, contentType: image.contentType, tamanho: image.size },
      select: { id: true },
    });
  });
  if (!created) {
    await getStorage().delete(chave);
    return fail(`No máximo ${MAX_FOTOS} fotos por pedido.`);
  }
  return ok(created);
}

/** Pedidos do cliente (mais novos primeiro). */
export async function listPedidosDoCliente(clienteId: string) {
  return getPrisma().pedidoOrcamento.findMany({
    where: { clienteId },
    orderBy: { createdAt: "desc" },
    take: 100,
    select: {
      id: true,
      status: true,
      createdAt: true,
      bairro: true,
      cidade: { select: { nome: true, uf: true } },
      subsegmento: { select: { nome: true, segmento: { select: { nome: true, slug: true } } } },
    },
  });
}

/**
 * Fotos do serviço feito (opcionais), enviadas pelo prestador do pedido
 * enquanto o serviço está agendado. Mesmas regras: regravadas sem metadados,
 * guardadas só pela chave, até ${MAX_FOTOS} por pedido.
 */
export async function addFotoConclusao(
  prestadorUserId: string,
  pedidoId: number,
  file: Buffer,
): Promise<Result<{ id: number }>> {
  const prisma = getPrisma();
  const pedido = await prisma.pedidoOrcamento.findFirst({
    where: { id: pedidoId, prestador: { userId: prestadorUserId, user: { active: true } } },
    select: { status: true, negocio: { select: { situacao: true } } },
  });
  if (!pedido) return fail("Pedido não encontrado.");
  if (pedido.status !== "fechado" || pedido.negocio?.situacao !== "agendado") {
    return fail("As fotos do serviço são enviadas enquanto o serviço está agendado.");
  }
  const image = await processImage(file);
  if (!image) return fail("Envie uma foto (JPG, PNG ou WebP) de até 8 MB.");
  const chave = `pedidos/${pedidoId}/conclusao-${crypto.randomUUID()}.jpg`;
  await getStorage().put(chave, image.body, image.contentType);
  const created = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "reforma_facil"."pedido_orcamento" WHERE "id" = ${pedidoId} FOR UPDATE`;
    const count = await tx.pedidoFoto.count({ where: { pedidoId, etapa: "conclusao" } });
    if (count >= MAX_FOTOS) return null;
    return tx.pedidoFoto.create({
      data: {
        pedidoId,
        chave,
        etapa: "conclusao",
        contentType: image.contentType,
        tamanho: image.size,
      },
      select: { id: true },
    });
  });
  if (!created) {
    await getStorage().delete(chave);
    return fail(`No máximo ${MAX_FOTOS} fotos do serviço.`);
  }
  return ok(created);
}
