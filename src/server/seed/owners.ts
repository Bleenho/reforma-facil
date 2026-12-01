import type { PrismaClient } from "@/generated/prisma/client";
import { checkPasswordPolicy, hashPassword, normalizeEmail } from "@/server/auth/password";

const OWNER_VARS = ["OWNER_EMAIL_1", "OWNER_EMAIL_2", "OWNER_EMAIL_3"] as const;

/**
 * Lê os e-mails e a senha inicial dos donos. OWNER_EMAIL_1 e a senha são
 * obrigatórios; OWNER_EMAIL_2 e OWNER_EMAIL_3 podem vir depois (é só rodar o
 * seed de novo). Falha com os nomes que faltam, sem mostrar valores.
 */
export function readOwnerConfig(env: Record<string, string | undefined>) {
  const missing = ["OWNER_EMAIL_1", "OWNER_INITIAL_PASSWORD"].filter((name) => !env[name]?.trim());
  if (missing.length > 0) {
    throw new Error(`Seed dos donos: faltam as variáveis ${missing.join(", ")}.`);
  }
  const present = OWNER_VARS.filter((name) => env[name]?.trim());
  const emails = present.map((name) => normalizeEmail(env[name]!));
  if (new Set(emails).size !== emails.length) {
    throw new Error("Seed dos donos: os e-mails dos donos precisam ser diferentes.");
  }
  const invalid = present.filter((_, i) => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emails[i]!));
  if (invalid.length > 0) {
    throw new Error(`Seed dos donos: e-mail inválido em ${invalid.join(", ")}.`);
  }
  const password = env.OWNER_INITIAL_PASSWORD!;
  const policyError = checkPasswordPolicy(password);
  if (policyError) throw new Error(`Seed dos donos: OWNER_INITIAL_PASSWORD fraca. ${policyError}`);
  return { emails, password };
}

/**
 * Cria os donos informados (até três) se ainda não existirem. Idempotente: quem já existe não é
 * alterado (a senha trocada por um dono nunca é sobrescrita).
 */
export async function seedOwners(prisma: PrismaClient, env: Record<string, string | undefined>) {
  const { emails, password } = readOwnerConfig(env);
  const created: string[] = [];
  for (const email of emails) {
    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) continue;
    const userId = crypto.randomUUID();
    await prisma.user.create({
      data: {
        id: userId,
        name: email.split("@")[0]!,
        email,
        emailVerified: true,
        role: "dono",
        mustChangePassword: true,
        accounts: {
          create: {
            id: crypto.randomUUID(),
            accountId: userId,
            providerId: "credential",
            password: await hashPassword(password),
          },
        },
      },
    });
    created.push(email);
  }
  return { created: created.length, existing: emails.length - created.length };
}
