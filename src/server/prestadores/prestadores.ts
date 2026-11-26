import { z } from "zod";
import { getPrisma } from "@/lib/db/prisma";
import { normalizeDocumento, normalizePhone, UFS } from "@/lib/br";
import { slugify } from "@/lib/slug";
import { normalizeEmail } from "@/server/auth/password";
import { fail, isUniqueViolation, ok, type Result, zodError } from "@/server/result";

export const prestadorInput = z.object({
  nome: z.string().trim().min(2, "Informe o nome.").max(120, "Nome muito longo."),
  email: z
    .string()
    .trim()
    .max(254, "E-mail muito longo.")
    .email("Informe um e-mail válido.")
    .transform(normalizeEmail),
  telefone: z.string().transform((v, ctx) => {
    const phone = normalizePhone(v);
    if (!phone) {
      ctx.addIssue({ code: "custom", message: "Informe um telefone válido com DDD." });
      return z.NEVER;
    }
    return phone;
  }),
  documento: z.string().transform((v, ctx) => {
    const doc = normalizeDocumento(v);
    if (!doc) {
      ctx.addIssue({ code: "custom", message: "Informe um CPF ou CNPJ válido." });
      return z.NEVER;
    }
    return doc;
  }),
  subsegmentoIds: z.array(z.number().int().positive()).max(100).default([]),
});
export type PrestadorInput = z.input<typeof prestadorInput>;

const EMAIL_EM_USO = "Já existe um usuário com esse e-mail.";
const NAO_ENCONTRADO = "Prestador não encontrado.";
const SUB_INVALIDO = "Escolha só subsegmentos ativos.";

/** Subsegmentos que podem ser escolhidos: ativos (e de segmento ativo). */
async function checkSubsegmentos(ids: number[], alreadyLinked: number[] = []) {
  const unique = [...new Set(ids)];
  const newOnes = unique.filter((id) => !alreadyLinked.includes(id));
  if (newOnes.length === 0) return unique;
  const valid = await getPrisma().subsegmento.count({
    where: { id: { in: newOnes }, ativo: true, segmento: { ativo: true } },
  });
  return valid === newOnes.length ? unique : null;
}

export async function createPrestador(input: PrestadorInput): Promise<Result<{ id: number }>> {
  const parsed = prestadorInput.safeParse(input);
  if (!parsed.success) return zodError(parsed.error);
  const data = parsed.data;
  const subs = await checkSubsegmentos(data.subsegmentoIds);
  if (!subs) return fail(SUB_INVALIDO);

  try {
    const prestador = await getPrisma().$transaction(async (tx) => {
      const user = await tx.user.create({
        data: {
          id: crypto.randomUUID(),
          name: data.nome,
          email: data.email,
          role: "prestador",
          emailVerified: false,
        },
      });
      return tx.prestador.create({
        data: {
          userId: user.id,
          telefone: data.telefone,
          documento: data.documento,
          subsegmentos: { create: subs.map((subsegmentoId) => ({ subsegmentoId })) },
        },
        select: { id: true },
      });
    });
    return ok(prestador);
  } catch (error) {
    if (isUniqueViolation(error)) return fail(EMAIL_EM_USO);
    throw error;
  }
}

export async function updatePrestador(id: number, input: PrestadorInput): Promise<Result> {
  const parsed = prestadorInput.safeParse(input);
  if (!parsed.success) return zodError(parsed.error);
  const data = parsed.data;
  const prisma = getPrisma();
  const current = await prisma.prestador.findUnique({
    where: { id },
    select: {
      userId: true,
      telefone: true,
      user: { select: { email: true } },
      subsegmentos: { select: { subsegmentoId: true } },
    },
  });
  if (!current) return fail(NAO_ENCONTRADO);
  const emailChanged = current.user.email !== data.email;
  const contactChanged = emailChanged || current.telefone !== data.telefone;
  const now = new Date();
  const subs = await checkSubsegmentos(
    data.subsegmentoIds,
    current.subsegmentos.map((s) => s.subsegmentoId),
  );
  if (!subs) return fail(SUB_INVALIDO);

  try {
    await prisma.$transaction([
      prisma.user.update({
        where: { id: current.userId },
        data: { name: data.nome, email: data.email },
      }),
      prisma.prestador.update({
        where: { id },
        data: { telefone: data.telefone, documento: data.documento },
      }),
      prisma.prestadorSubsegmento.deleteMany({
        where: { prestadorId: id, subsegmentoId: { notIn: subs } },
      }),
      prisma.prestadorSubsegmento.createMany({
        data: subs.map((subsegmentoId) => ({ prestadorId: id, subsegmentoId })),
        skipDuplicates: true,
      }),
      // Contato corrigido: o que foi mandado para o contato antigo deixa de valer.
      ...(contactChanged
        ? [
            prisma.convitePrestador.updateMany({
              where: { prestadorId: id, usedAt: null, revokedAt: null },
              data: { revokedAt: now },
            }),
          ]
        : []),
      ...(emailChanged
        ? [
            prisma.passwordResetToken.updateMany({
              where: { userId: current.userId, usedAt: null },
              data: { usedAt: now },
            }),
            prisma.session.deleteMany({ where: { userId: current.userId } }),
          ]
        : []),
    ]);
    return ok(undefined);
  } catch (error) {
    if (isUniqueViolation(error)) return fail(EMAIL_EM_USO);
    throw error;
  }
}

/**
 * Desativar: o prestador não entra mais (o login e cada página checam "ativo"),
 * as sessões abertas caem e os convites pendentes são revogados.
 */
export async function setPrestadorAtivo(
  id: number,
  ativo: boolean,
  now = new Date(),
): Promise<Result> {
  const prisma = getPrisma();
  const prestador = await prisma.prestador.findUnique({ where: { id }, select: { userId: true } });
  if (!prestador) return fail(NAO_ENCONTRADO);
  await prisma.$transaction([
    prisma.user.update({ where: { id: prestador.userId }, data: { active: ativo } }),
    ...(ativo
      ? []
      : [
          prisma.session.deleteMany({ where: { userId: prestador.userId } }),
          prisma.convitePrestador.updateMany({
            where: { prestadorId: id, usedAt: null, revokedAt: null },
            data: { revokedAt: now },
          }),
          prisma.passwordResetToken.updateMany({
            where: { userId: prestador.userId, usedAt: null },
            data: { usedAt: now },
          }),
        ]),
  ]);
  return ok(undefined);
}

// ---------------------------- Cidades ----------------------------

export const cidadeInput = z.object({
  nome: z.string().trim().min(2, "Informe a cidade.").max(80, "Nome da cidade muito longo."),
  uf: z.enum(UFS, { message: "Escolha o estado (UF)." }),
});

/** Nome com iniciais maiúsculas ("são paulo" -> "São Paulo"), mantendo "de", "da"... */
export function tidyCityName(nome: string): string {
  const small = new Set(["de", "da", "do", "das", "dos", "e"]);
  return nome
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase()
    .split(" ")
    .map((w, i) => (i > 0 && small.has(w) ? w : w.charAt(0).toUpperCase() + w.slice(1)))
    .join(" ");
}

export async function addCidade(
  prestadorId: number,
  input: { nome: string; uf: string },
): Promise<Result<{ cidadeId: number }>> {
  const parsed = cidadeInput.safeParse(input);
  if (!parsed.success) return zodError(parsed.error);
  const prisma = getPrisma();
  const prestador = await prisma.prestador.findUnique({ where: { id: prestadorId } });
  if (!prestador) return fail(NAO_ENCONTRADO);
  const nome = tidyCityName(parsed.data.nome);
  const slug = `${slugify(nome)}-${parsed.data.uf.toLowerCase()}`;
  const cidade = await prisma.cidade.upsert({
    where: { slug },
    update: {},
    create: { nome, uf: parsed.data.uf, slug },
  });
  await prisma.prestadorCidade.createMany({
    data: [{ prestadorId, cidadeId: cidade.id }],
    skipDuplicates: true,
  });
  return ok({ cidadeId: cidade.id });
}

export async function removeCidade(prestadorId: number, cidadeId: number): Promise<Result> {
  await getPrisma().prestadorCidade.deleteMany({ where: { prestadorId, cidadeId } });
  return ok(undefined);
}

/** Cidades com pelo menos um prestador ativo (para o cliente escolher). */
export async function listCidadesAtendidas() {
  return getPrisma().cidade.findMany({
    where: { prestadores: { some: { prestador: { user: { active: true } } } } },
    orderBy: [{ uf: "asc" }, { nome: "asc" }],
    select: { id: true, nome: true, uf: true, slug: true },
  });
}

// ---------------------------- Leitura ----------------------------

export async function listPrestadores() {
  return getPrisma().prestador.findMany({
    orderBy: { user: { name: "asc" } },
    select: {
      id: true,
      telefone: true,
      user: { select: { name: true, email: true, active: true } },
      _count: { select: { subsegmentos: true, cidades: true } },
      cidades: { select: { cidade: { select: { nome: true, uf: true } } } },
    },
  });
}

export async function getPrestador(id: number) {
  return getPrisma().prestador.findUnique({
    where: { id },
    select: {
      id: true,
      telefone: true,
      documento: true,
      createdAt: true,
      user: {
        select: {
          id: true,
          name: true,
          email: true,
          active: true,
          accounts: { where: { providerId: "credential" }, select: { id: true } },
        },
      },
      subsegmentos: { select: { subsegmentoId: true } },
      cidades: {
        orderBy: { cidade: { nome: "asc" } },
        select: { cidade: { select: { id: true, nome: true, uf: true } } },
      },
    },
  });
}

/** Prestador da sessão (pelo id do usuário), só se ativo. */
export async function getPrestadorByUserId(userId: string) {
  return getPrisma().prestador.findFirst({
    where: { userId, user: { active: true, role: "prestador" } },
    select: { id: true, userId: true },
  });
}
