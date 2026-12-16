import { z } from "zod";
import { getPrisma } from "@/lib/db/prisma";
import { slugify } from "@/lib/slug";
import { fail, isNotFound, isUniqueViolation, ok, type Result, zodError } from "@/server/result";

// ---------------------------------------------------------------------------
// Regras do catálogo
// - Sem exclusão definitiva: segmentos, subsegmentos e perguntas são desativados.
// - Desativar um segmento NÃO mexe no "ativo" dos subsegmentos; um subsegmento
//   só fica disponível (cliente e prestadores) quando ele E o segmento estão
//   ativos. Reativar o segmento traz de volta os subsegmentos como estavam.
// ---------------------------------------------------------------------------

const nome = z
  .string()
  .trim()
  .min(1, "Informe o nome.")
  .max(80, "O nome pode ter no máximo 80 caracteres.");
const descricao = z
  .string()
  .trim()
  .max(300, "A descrição pode ter no máximo 300 caracteres.")
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional();

export const segmentoInput = z.object({ nome, descricao });
export type SegmentoInput = z.input<typeof segmentoInput>;

const TIPOS = ["texto_curto", "texto_longo", "numero", "sim_nao", "opcoes"] as const;
export type TipoPergunta = (typeof TIPOS)[number];
export const TIPO_LABEL: Record<TipoPergunta, string> = {
  texto_curto: "Resposta curta",
  texto_longo: "Resposta longa",
  numero: "Número",
  sim_nao: "Sim ou não",
  opcoes: "Escolher uma opção",
};

export const perguntaInput = z
  .object({
    texto: z
      .string()
      .trim()
      .min(3, "Escreva a pergunta.")
      .max(200, "A pergunta pode ter no máximo 200 caracteres."),
    tipo: z.enum(TIPOS, { message: "Escolha o tipo de resposta." }),
    obrigatoria: z.boolean().default(false),
    opcoes: z
      .array(z.string().trim().min(1).max(60, "Cada opção pode ter no máximo 60 caracteres."))
      .max(20, "No máximo 20 opções.")
      .default([]),
  })
  .transform((v) => ({ ...v, opcoes: v.tipo === "opcoes" ? [...new Set(v.opcoes)] : [] }))
  .refine((v) => v.tipo !== "opcoes" || v.opcoes.length >= 2, {
    message: "Informe pelo menos duas opções (uma por linha).",
  });
export type PerguntaInput = z.input<typeof perguntaInput>;

const DUPLICADO_SEGMENTO = "Já existe um segmento com esse nome.";
const DUPLICADO_SUB = "Já existe um subsegmento com esse nome neste segmento.";
const NAO_ENCONTRADO = "Item não encontrado.";

// ---------------------------- Leitura ----------------------------

/** Catálogo completo para os donos (ativos e inativos). */
export async function listCatalogForOwners() {
  return getPrisma().segmento.findMany({
    orderBy: [{ ordem: "asc" }, { nome: "asc" }],
    include: {
      subsegmentos: {
        orderBy: [{ ordem: "asc" }, { nome: "asc" }],
        include: { _count: { select: { perguntas: { where: { ativa: true } } } } },
      },
    },
  });
}

/** Catálogo público: só segmentos ativos e subsegmentos ativos de segmentos ativos. */
export async function listActiveCatalog() {
  return getPrisma().segmento.findMany({
    where: { ativo: true },
    orderBy: [{ ordem: "asc" }, { nome: "asc" }],
    select: {
      id: true,
      nome: true,
      slug: true,
      descricao: true,
      subsegmentos: {
        where: { ativo: true },
        orderBy: [{ ordem: "asc" }, { nome: "asc" }],
        select: { id: true, nome: true, slug: true, descricao: true },
      },
    },
  });
}

/** Subsegmento disponível (ele e o segmento ativos), pelo slug. */
export async function findActiveSubsegmentoBySlug(segmentoSlug: string, subsegmentoSlug: string) {
  return getPrisma().subsegmento.findFirst({
    where: {
      slug: subsegmentoSlug,
      ativo: true,
      segmento: { slug: segmentoSlug, ativo: true },
    },
    select: {
      id: true,
      nome: true,
      slug: true,
      segmento: { select: { id: true, nome: true, slug: true } },
    },
  });
}

/** Perguntas ativas de um subsegmento, na ordem, para o formulário do cliente. */
export async function listActivePerguntas(subsegmentoId: number) {
  return getPrisma().pergunta.findMany({
    where: { subsegmentoId, ativa: true },
    orderBy: [{ ordem: "asc" }, { id: "asc" }],
    select: { id: true, texto: true, tipo: true, obrigatoria: true, opcoes: true },
  });
}

export async function getSubsegmentoForOwners(id: number) {
  return getPrisma().subsegmento.findUnique({
    where: { id },
    include: {
      segmento: { select: { id: true, nome: true, ativo: true } },
      perguntas: { orderBy: [{ ordem: "asc" }, { id: "asc" }] },
    },
  });
}

// ---------------------------- Segmentos ----------------------------

async function nextOrder(model: "segmento" | "subsegmento" | "pergunta", where: object = {}) {
  const prisma = getPrisma();
  // Cada model tem "ordem"; o maior + 1 coloca o novo no fim.
  const delegate = prisma[model] as unknown as {
    aggregate: (args: object) => Promise<{ _max: { ordem: number | null } }>;
  };
  const agg = await delegate.aggregate({ where, _max: { ordem: true } });
  return (agg._max.ordem ?? 0) + 1;
}

export async function createSegmento(input: SegmentoInput): Promise<Result<{ id: number }>> {
  const parsed = segmentoInput.safeParse(input);
  if (!parsed.success) return zodError(parsed.error);
  try {
    const created = await getPrisma().segmento.create({
      data: {
        nome: parsed.data.nome,
        slug: slugify(parsed.data.nome),
        descricao: parsed.data.descricao ?? null,
        ordem: await nextOrder("segmento"),
      },
      select: { id: true },
    });
    return ok(created);
  } catch (error) {
    if (isUniqueViolation(error)) return fail(DUPLICADO_SEGMENTO);
    throw error;
  }
}

export async function updateSegmento(id: number, input: SegmentoInput): Promise<Result> {
  const parsed = segmentoInput.safeParse(input);
  if (!parsed.success) return zodError(parsed.error);
  try {
    await getPrisma().segmento.update({
      where: { id },
      data: {
        nome: parsed.data.nome,
        slug: slugify(parsed.data.nome),
        descricao: parsed.data.descricao ?? null,
      },
    });
    return ok(undefined);
  } catch (error) {
    if (isUniqueViolation(error)) return fail(DUPLICADO_SEGMENTO);
    if (isNotFound(error)) return fail(NAO_ENCONTRADO);
    throw error;
  }
}

export async function setSegmentoAtivo(id: number, ativo: boolean): Promise<Result> {
  const updated = await getPrisma().segmento.updateMany({ where: { id }, data: { ativo } });
  return updated.count === 1 ? ok(undefined) : fail(NAO_ENCONTRADO);
}

/**
 * Os donos decidem se, neste segmento, a parcela só é liberada depois do cliente
 * aprovar a etapa da obra. Vale para os negócios novos: cada negócio guarda o
 * valor do momento em que fechou.
 */
export async function setSegmentoExigeAprovacaoEtapa(id: number, exige: boolean): Promise<Result> {
  const updated = await getPrisma().segmento.updateMany({
    where: { id },
    data: { exigeAprovacaoEtapa: exige },
  });
  return updated.count === 1 ? ok(undefined) : fail(NAO_ENCONTRADO);
}

// ---------------------------- Subsegmentos ----------------------------

export async function createSubsegmento(
  segmentoId: number,
  input: SegmentoInput,
): Promise<Result<{ id: number }>> {
  const parsed = segmentoInput.safeParse(input);
  if (!parsed.success) return zodError(parsed.error);
  const segmento = await getPrisma().segmento.findUnique({ where: { id: segmentoId } });
  if (!segmento) return fail(NAO_ENCONTRADO);
  try {
    const created = await getPrisma().subsegmento.create({
      data: {
        segmentoId,
        nome: parsed.data.nome,
        slug: slugify(parsed.data.nome),
        descricao: parsed.data.descricao ?? null,
        ordem: await nextOrder("subsegmento", { segmentoId }),
      },
      select: { id: true },
    });
    return ok(created);
  } catch (error) {
    if (isUniqueViolation(error)) return fail(DUPLICADO_SUB);
    throw error;
  }
}

export async function updateSubsegmento(id: number, input: SegmentoInput): Promise<Result> {
  const parsed = segmentoInput.safeParse(input);
  if (!parsed.success) return zodError(parsed.error);
  try {
    await getPrisma().subsegmento.update({
      where: { id },
      data: {
        nome: parsed.data.nome,
        slug: slugify(parsed.data.nome),
        descricao: parsed.data.descricao ?? null,
      },
    });
    return ok(undefined);
  } catch (error) {
    if (isUniqueViolation(error)) return fail(DUPLICADO_SUB);
    if (isNotFound(error)) return fail(NAO_ENCONTRADO);
    throw error;
  }
}

export async function setSubsegmentoAtivo(id: number, ativo: boolean): Promise<Result> {
  const updated = await getPrisma().subsegmento.updateMany({ where: { id }, data: { ativo } });
  return updated.count === 1 ? ok(undefined) : fail(NAO_ENCONTRADO);
}

// ---------------------------- Ordem ----------------------------

type Orderable = "segmento" | "subsegmento" | "pergunta";

/** Troca a posição com o vizinho de cima ou de baixo (dentro do mesmo grupo). */
export async function move(
  model: Orderable,
  id: number,
  direction: "up" | "down",
): Promise<Result> {
  return getPrisma().$transaction(async (tx) => {
    const list = await (async () => {
      if (model === "segmento") {
        return tx.segmento.findMany({
          orderBy: [{ ordem: "asc" }, { id: "asc" }],
          select: { id: true },
        });
      }
      if (model === "subsegmento") {
        const item = await tx.subsegmento.findUnique({
          where: { id },
          select: { segmentoId: true },
        });
        if (!item) return null;
        return tx.subsegmento.findMany({
          where: { segmentoId: item.segmentoId },
          orderBy: [{ ordem: "asc" }, { id: "asc" }],
          select: { id: true },
        });
      }
      const item = await tx.pergunta.findUnique({ where: { id }, select: { subsegmentoId: true } });
      if (!item) return null;
      return tx.pergunta.findMany({
        where: { subsegmentoId: item.subsegmentoId },
        orderBy: [{ ordem: "asc" }, { id: "asc" }],
        select: { id: true },
      });
    })();
    if (!list) return fail(NAO_ENCONTRADO);
    const ids = list.map((x) => x.id);
    const index = ids.indexOf(id);
    if (index === -1) return fail(NAO_ENCONTRADO);
    const target = direction === "up" ? index - 1 : index + 1;
    if (target < 0 || target >= ids.length) return ok(undefined);
    [ids[index], ids[target]] = [ids[target]!, ids[index]!];
    // Regrava a ordem do grupo inteiro (1, 2, 3...) para não haver empates.
    for (const [position, itemId] of ids.entries()) {
      const data = { ordem: position + 1 };
      if (model === "segmento") await tx.segmento.update({ where: { id: itemId }, data });
      else if (model === "subsegmento")
        await tx.subsegmento.update({ where: { id: itemId }, data });
      else await tx.pergunta.update({ where: { id: itemId }, data });
    }
    return ok(undefined);
  });
}

// ---------------------------- Perguntas ----------------------------

export async function createPergunta(
  subsegmentoId: number,
  input: PerguntaInput,
): Promise<Result<{ id: number }>> {
  const parsed = perguntaInput.safeParse(input);
  if (!parsed.success) return zodError(parsed.error);
  const sub = await getPrisma().subsegmento.findUnique({ where: { id: subsegmentoId } });
  if (!sub) return fail(NAO_ENCONTRADO);
  const created = await getPrisma().pergunta.create({
    data: { subsegmentoId, ...parsed.data, ordem: await nextOrder("pergunta", { subsegmentoId }) },
    select: { id: true },
  });
  return ok(created);
}

export async function updatePergunta(id: number, input: PerguntaInput): Promise<Result> {
  const parsed = perguntaInput.safeParse(input);
  if (!parsed.success) return zodError(parsed.error);
  const updated = await getPrisma().pergunta.updateMany({ where: { id }, data: parsed.data });
  return updated.count === 1 ? ok(undefined) : fail(NAO_ENCONTRADO);
}

export async function setPerguntaAtiva(id: number, ativa: boolean): Promise<Result> {
  const updated = await getPrisma().pergunta.updateMany({ where: { id }, data: { ativa } });
  return updated.count === 1 ? ok(undefined) : fail(NAO_ENCONTRADO);
}
