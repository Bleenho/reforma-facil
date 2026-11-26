import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { getServerEnv } from "@/lib/env";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

function createPrismaClient() {
  const adapter = new PrismaPg(
    { connectionString: getServerEnv().DATABASE_URL },
    { schema: "reforma_facil" },
  );
  return new PrismaClient({ adapter });
}

/**
 * Cliente Prisma único. Criado só na primeira chamada, para o build
 * (que não tem DATABASE_URL) não tentar conectar.
 */
export function getPrisma(): PrismaClient {
  globalForPrisma.prisma ??= createPrismaClient();
  return globalForPrisma.prisma;
}
