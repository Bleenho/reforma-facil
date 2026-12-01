import type { Papel } from "@/generated/prisma/enums";
import { getPrisma } from "@/lib/db/prisma";
import { hashPassword } from "@/server/auth/password";

/** Esvazia todas as tabelas do schema reforma_facil no banco de TESTE (menos as migrations). */
export async function resetDatabase() {
  const prisma = getPrisma();
  const url = process.env.DATABASE_URL ?? "";
  if (!url.includes("reforma_test")) {
    throw new Error("resetDatabase só roda no banco reforma_test.");
  }
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'reforma_facil' AND tablename <> '_prisma_migrations'
  `;
  if (tables.length === 0) return;
  const list = tables.map((t) => `"reforma_facil"."${t.tablename}"`).join(", ");
  await prisma.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}

/** Cria um usuário com senha (dono ou prestador) direto no banco de teste. */
export async function createPasswordUser(options: {
  email: string;
  password: string;
  role?: Papel;
  name?: string;
  mustChangePassword?: boolean;
  active?: boolean;
}) {
  const id = crypto.randomUUID();
  await getPrisma().user.create({
    data: {
      id,
      email: options.email,
      name: options.name ?? options.email.split("@")[0]!,
      role: options.role ?? "dono",
      mustChangePassword: options.mustChangePassword ?? false,
      active: options.active ?? true,
      emailVerified: true,
      accounts: {
        create: {
          id: crypto.randomUUID(),
          accountId: id,
          providerId: "credential",
          password: await hashPassword(options.password),
        },
      },
    },
  });
  return id;
}

/** Cria um cliente (sem senha), como se tivesse entrado por Google ou link mágico. */
export async function createClientUser(email: string, name = "Cliente Teste") {
  const id = crypto.randomUUID();
  await getPrisma().user.create({
    data: { id, email, name, role: "cliente", emailVerified: true },
  });
  return id;
}

export const ipHeaders = (ip = "10.0.0.1") => new Headers({ "x-real-ip": ip });
