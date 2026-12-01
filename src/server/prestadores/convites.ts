import { getPrisma } from "@/lib/db/prisma";
import { getServerEnv } from "@/lib/env";
import { generateToken, hashToken } from "@/lib/tokens";
import { checkPasswordPolicy, hashPassword } from "@/server/auth/password";
import { consumeRateLimit, rateLimitKey } from "@/server/rate-limit";
import { fail, ok, type Result } from "@/server/result";

export const INVITE_TTL_MS = 24 * 60 * 60 * 1000; // 1 dia

export type ConviteStatus = "pendente" | "expirado" | "usado" | "revogado";

export function conviteStatus(
  c: { usedAt: Date | null; revokedAt: Date | null; expiresAt: Date },
  now = new Date(),
): ConviteStatus {
  if (c.usedAt) return "usado";
  if (c.revokedAt) return "revogado";
  if (c.expiresAt <= now) return "expirado";
  return "pendente";
}

export const INVALID_INVITE =
  "Este convite não vale mais: já foi usado, venceu ou está incompleto. Peça um novo convite a quem cadastrou você.";

/**
 * Gera um convite novo (só o hash vai para o banco) e revoga os pendentes do
 * mesmo prestador. O link em claro só existe nesta resposta.
 */
export async function createInvite(
  prestadorId: number,
  createdById: string,
  now = new Date(),
): Promise<Result<{ link: string; expiresAt: Date }>> {
  const token = generateToken();
  const expiresAt = new Date(now.getTime() + INVITE_TTL_MS);
  const result = await getPrisma().$transaction(async (tx) => {
    // Trava a linha do prestador: dois cliques (ou dois donos) não deixam dois
    // convites valendo, e desativar ao mesmo tempo não deixa convite sobrando.
    const locked = await tx.$queryRaw<{ id: number }[]>`
      SELECT "id" FROM "reforma_facil"."prestador" WHERE "id" = ${prestadorId} FOR UPDATE
    `;
    if (locked.length === 0) return fail("Prestador não encontrado.");
    const prestador = await tx.prestador.findUniqueOrThrow({
      where: { id: prestadorId },
      select: {
        user: {
          select: {
            active: true,
            accounts: { where: { providerId: "credential" }, select: { id: true } },
          },
        },
      },
    });
    if (!prestador.user.active) return fail("Reative o prestador antes de convidar.");
    if (prestador.user.accounts.length > 0) {
      return fail(
        "Este prestador já criou a senha. Se esqueceu, ele usa “Esqueci a senha” no login.",
      );
    }
    await tx.convitePrestador.updateMany({
      where: { prestadorId, usedAt: null, revokedAt: null, expiresAt: { gt: now } },
      data: { revokedAt: now },
    });
    await tx.convitePrestador.create({
      data: { prestadorId, tokenHash: hashToken(token), expiresAt, createdById },
    });
    return ok(undefined);
  });
  if (!result.ok) return result;
  return ok({ link: `${getServerEnv().APP_URL}/convite/${token}`, expiresAt });
}

/** Convite válido para mostrar a página (nome e e-mail do prestador). */
export async function findValidInvite(token: string, now = new Date()) {
  if (!token || token.length > 200) return null;
  const invite = await getPrisma().convitePrestador.findUnique({
    where: { tokenHash: hashToken(token) },
    select: {
      id: true,
      usedAt: true,
      revokedAt: true,
      expiresAt: true,
      prestador: { select: { user: { select: { name: true, email: true, active: true } } } },
    },
  });
  if (!invite || conviteStatus(invite, now) !== "pendente" || !invite.prestador.user.active) {
    return null;
  }
  return { name: invite.prestador.user.name, email: invite.prestador.user.email };
}

/**
 * Prestador aceita o convite e cria a senha. Atômico: duas submissões ao mesmo
 * tempo não criam duas senhas (o convite é "gasto" numa única instrução e a
 * conta de senha é única por usuário).
 */
export async function acceptInvite(
  token: string,
  input: { password: string; confirmPassword: string },
  now = new Date(),
  ip = "desconhecido",
): Promise<Result<{ email: string }>> {
  const policyError = checkPasswordPolicy(input.password);
  if (policyError) return fail(policyError);
  if (input.password !== input.confirmPassword) return fail("A confirmação não é igual à senha.");
  if (!token || token.length > 200) return fail(INVALID_INVITE);
  // Página pública: limita por IP e só calcula o hash da senha (caro) se o convite valer.
  if (!(await consumeRateLimit(rateLimitKey("convite:ip", ip), 20, 60 * 60 * 1000, now))) {
    return fail("Muitas tentativas. Espere um pouco e tente de novo.");
  }
  if (!(await findValidInvite(token, now))) return fail(INVALID_INVITE);

  const passwordHash = await hashPassword(input.password);
  const prisma = getPrisma();
  try {
    return await prisma.$transaction(async (tx) => {
      const invite = await tx.convitePrestador.findUnique({
        where: { tokenHash: hashToken(token) },
        select: {
          id: true,
          prestador: { select: { userId: true, user: { select: { email: true } } } },
        },
      });
      if (!invite) return fail(INVALID_INVITE);
      const claimed = await tx.convitePrestador.updateMany({
        where: {
          id: invite.id,
          usedAt: null,
          revokedAt: null,
          expiresAt: { gt: now },
          prestador: { user: { active: true } },
        },
        data: { usedAt: now },
      });
      if (claimed.count !== 1) return fail(INVALID_INVITE);
      const userId = invite.prestador.userId;
      await tx.account.create({
        data: {
          id: crypto.randomUUID(),
          accountId: userId,
          providerId: "credential",
          userId,
          password: passwordHash,
        },
      });
      await tx.user.update({ where: { id: userId }, data: { emailVerified: true } });
      return ok({ email: invite.prestador.user.email });
    });
  } catch {
    // Ex.: conta de senha já existe (corrida). Nada foi gravado.
    return fail(INVALID_INVITE);
  }
}

export async function latestInvite(prestadorId: number) {
  return getPrisma().convitePrestador.findFirst({
    where: { prestadorId },
    orderBy: { createdAt: "desc" },
    select: { id: true, createdAt: true, expiresAt: true, usedAt: true, revokedAt: true },
  });
}
