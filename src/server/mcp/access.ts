import type { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db/prisma";

/**
 * Conexões do Claude (MCP) de um usuário. Apagar o consentimento corta o acesso na
 * hora: /api/mcp exige um consentimento vivo para o aplicativo do token.
 */

type Db = Prisma.TransactionClient | ReturnType<typeof getPrisma>;

/** Operações que desconectam todos os aplicativos MCP do usuário (para usar em transação). */
export function revokeMcpOps(db: Db, userId: string) {
  return [
    db.oauthAccessToken.deleteMany({ where: { userId } }),
    db.oauthRefreshToken.deleteMany({ where: { userId } }),
    db.oauthConsent.deleteMany({ where: { userId } }),
  ];
}

export async function revokeMcpAccess(userId: string) {
  const prisma = getPrisma();
  await prisma.$transaction(revokeMcpOps(prisma, userId));
}

/** O dono autorizou este aplicativo e não desconectou depois. */
export async function hasMcpConsent(userId: string, clientId: string): Promise<boolean> {
  const n = await getPrisma().oauthConsent.count({ where: { userId, clientId } });
  return n > 0;
}

/** Aplicativos conectados (para a tela "Minha conta"). */
export async function listMcpConnections(userId: string) {
  const rows = await getPrisma().oauthConsent.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    select: { createdAt: true, client: { select: { name: true } } },
  });
  return rows.map((r) => ({ nome: r.client.name ?? "Aplicativo", desde: r.createdAt }));
}
