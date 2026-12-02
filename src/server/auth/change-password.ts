import { getPrisma } from "@/lib/db/prisma";
import { consumeRateLimit } from "@/server/rate-limit";
import { checkPasswordPolicy, hashPassword, verifyPassword } from "./password";
import { revokeMcpOps } from "@/server/mcp/access";

export type ChangePasswordResult = { ok: true } | { ok: false; error: string };

const ATTEMPTS = { max: 5, windowMs: 15 * 60 * 1000 };
export const TOO_MANY_ATTEMPTS = "Muitas tentativas. Espere alguns minutos e tente de novo.";

/**
 * Troca de senha de quem está logado (obrigatória no primeiro acesso dos donos).
 * Derruba as outras sessões do usuário; mantém só a atual.
 */
export async function changePassword(
  userId: string,
  input: { currentPassword: string; newPassword: string; confirmPassword: string },
  currentSessionToken: string | null = null,
  now = new Date(),
): Promise<ChangePasswordResult> {
  const policyError = checkPasswordPolicy(input.newPassword);
  if (policyError) return { ok: false, error: policyError };
  if (input.newPassword !== input.confirmPassword) {
    return { ok: false, error: "A confirmação não é igual à nova senha." };
  }
  if (!(await consumeRateLimit(`chpw:user:${userId}`, ATTEMPTS.max, ATTEMPTS.windowMs, now))) {
    return { ok: false, error: TOO_MANY_ATTEMPTS };
  }

  const prisma = getPrisma();
  const account = await prisma.account.findFirst({
    where: { userId, providerId: "credential" },
    select: { id: true, password: true },
  });
  if (!account?.password) return { ok: false, error: "Esta conta não usa senha." };

  if (!(await verifyPassword({ hash: account.password, password: input.currentPassword }))) {
    return { ok: false, error: "A senha atual está incorreta." };
  }
  if (await verifyPassword({ hash: account.password, password: input.newPassword })) {
    return { ok: false, error: "A nova senha precisa ser diferente da atual." };
  }

  const newHash = await hashPassword(input.newPassword);
  await prisma.$transaction([
    prisma.account.update({ where: { id: account.id }, data: { password: newHash } }),
    prisma.user.update({ where: { id: userId }, data: { mustChangePassword: false } }),
    prisma.session.deleteMany({
      where: currentSessionToken ? { userId, NOT: { token: currentSessionToken } } : { userId },
    }),
    // Senha nova desconecta o Claude (MCP): é preciso autorizar de novo.
    ...revokeMcpOps(prisma, userId),
  ]);
  return { ok: true };
}
