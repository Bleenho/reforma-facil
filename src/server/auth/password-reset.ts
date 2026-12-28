import { getEmailSender } from "@/lib/email";
import { getPrisma } from "@/lib/db/prisma";
import { getServerEnv } from "@/lib/env";
import { generateToken, hashToken } from "@/lib/tokens";
import { consumeRateLimit, rateLimitKey } from "@/server/rate-limit";
import { checkPasswordPolicy, hashPassword, normalizeEmail } from "./password";
import { isPasswordRole, type Papel } from "./roles";
import { revokeMcpOps } from "@/server/mcp/access";

/** Resposta sempre igual, exista ou não o e-mail. */
export const RESET_REQUESTED_MESSAGE =
  "Se este e-mail tiver cadastro, enviamos um link para criar uma nova senha. Confira sua caixa de entrada.";

export const INVALID_LINK_ERROR =
  "Este link não vale mais: já foi usado, venceu ou está incompleto. Peça um novo em Esqueci a senha.";

const IP_LIMIT = { max: 10, windowMs: 60 * 60 * 1000 };
const EMAIL_LIMIT = { max: 3, windowMs: 15 * 60 * 1000 };

/** Gera o token (só o hash vai para o banco) e invalida os pedidos anteriores do usuário. */
export async function createPasswordResetToken(userId: string, now = new Date()): Promise<string> {
  const env = getServerEnv();
  const token = generateToken();
  const prisma = getPrisma();
  await prisma.$transaction([
    prisma.passwordResetToken.updateMany({
      where: { userId, usedAt: null },
      data: { usedAt: now },
    }),
    prisma.passwordResetToken.create({
      data: {
        userId,
        tokenHash: hashToken(token),
        expiresAt: new Date(now.getTime() + env.PASSWORD_RESET_MINUTES * 60 * 1000),
      },
    }),
  ]);
  return token;
}

/** Token existe, não venceu e não foi usado. */
export async function findValidResetToken(token: string, now = new Date()) {
  if (!token) return null;
  const record = await getPrisma().passwordResetToken.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { id: true, userId: true, expiresAt: true, usedAt: true },
  });
  if (!record || record.usedAt || record.expiresAt <= now) return null;
  return record;
}

type Defer = (task: () => Promise<void>) => void | Promise<void>;

/**
 * Pedido de "esqueci a senha": envia o link só se o usuário com senha existir.
 * O trabalho de verdade (token e e-mail) vai para `defer` — na action é o
 * `after()` do Next, que roda depois da resposta, para o tempo de resposta
 * não revelar se o e-mail existe. Nos testes roda na hora.
 */
export async function requestPasswordReset(
  emailInput: string,
  ip: string,
  options: { now?: Date; defer?: Defer } = {},
) {
  const now = options.now ?? new Date();
  const defer: Defer = options.defer ?? ((task) => task());
  const email = normalizeEmail(emailInput);
  const result = { message: RESET_REQUESTED_MESSAGE };
  if (!email || email.length > 254) return result;

  const ipOk = await consumeRateLimit(
    rateLimitKey("reset:ip", ip),
    IP_LIMIT.max,
    IP_LIMIT.windowMs,
    now,
  );
  const emailOk = await consumeRateLimit(
    rateLimitKey("reset:email", email),
    EMAIL_LIMIT.max,
    EMAIL_LIMIT.windowMs,
    now,
  );
  if (!ipOk || !emailOk) return result;

  await defer(() => sendResetLink(email, now));
  return result;
}

async function sendResetLink(email: string, now: Date) {
  const env = getServerEnv();
  const user = await getPrisma().user.findUnique({
    where: { email },
    select: { id: true, name: true, role: true, active: true },
  });
  if (!user || !user.active || !isPasswordRole(user.role)) return;

  const token = await createPasswordResetToken(user.id, now);
  const link = `${env.APP_URL}/redefinir-senha?token=${encodeURIComponent(token)}`;
  try {
    await getEmailSender().send({
      to: email,
      subject: "Criar uma nova senha | De Forma Rápida",
      text: [
        `Olá, ${user.name}.`,
        "",
        `Para criar uma nova senha, abra o link abaixo. Ele vale por ${env.PASSWORD_RESET_MINUTES} minutos e só funciona uma vez.`,
        "",
        link,
        "",
        "Se você não pediu, ignore este e-mail.",
      ].join("\n"),
    });
  } catch {
    // Sem detalhes: a mensagem tem o token.
    console.error("Falha ao enviar o e-mail de redefinição de senha.");
  }
}

export type ResetPasswordResult = { ok: true; role: Papel } | { ok: false; error: string };

/**
 * Grava a nova senha, gasta o token (uso único, atômico) e derruba as sessões abertas.
 * Receber o link no e-mail prova a posse dele: o e-mail passa a contar como confirmado.
 * Cliente que ainda não tinha senha (entrou por Google ou link) cria a primeira aqui.
 */
export async function resetPassword(
  token: string,
  input: { newPassword: string; confirmPassword: string },
  now = new Date(),
): Promise<ResetPasswordResult> {
  const policyError = checkPasswordPolicy(input.newPassword);
  if (policyError) return { ok: false, error: policyError };
  if (input.newPassword !== input.confirmPassword) {
    return { ok: false, error: "A confirmação não é igual à nova senha." };
  }
  const record = await findValidResetToken(token, now);
  if (!record) return { ok: false, error: INVALID_LINK_ERROR };

  const newHash = await hashPassword(input.newPassword);
  let role: Papel | null = null;
  const done = await getPrisma().$transaction(async (tx) => {
    const claimed = await tx.passwordResetToken.updateMany({
      // Só usuário ativo: prestador desativado depois do pedido não redefine.
      where: { id: record.id, usedAt: null, expiresAt: { gt: now }, user: { active: true } },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) return false;
    const updated = await tx.account.updateMany({
      where: { userId: record.userId, providerId: "credential" },
      data: { password: newHash },
    });
    const user = await tx.user.findUniqueOrThrow({
      where: { id: record.userId },
      select: { role: true },
    });
    if (updated.count === 0) {
      if (user.role !== "cliente") throw new Error("Conta de senha não encontrada.");
      await tx.account.create({
        data: {
          id: crypto.randomUUID(),
          accountId: record.userId,
          providerId: "credential",
          userId: record.userId,
          password: newHash,
        },
      });
    }
    role = user.role;
    await tx.user.update({
      where: { id: record.userId },
      data: {
        mustChangePassword: false,
        failedLoginCount: 0,
        lockedUntil: null,
        emailVerified: true,
      },
    });
    await tx.session.deleteMany({ where: { userId: record.userId } });
    // Senha nova desconecta o Claude (MCP).
    for (const op of revokeMcpOps(tx, record.userId)) await op;
    return true;
  });
  return done && role ? { ok: true, role } : { ok: false, error: INVALID_LINK_ERROR };
}
