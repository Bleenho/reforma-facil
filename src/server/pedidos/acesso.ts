import type { Prisma } from "@/generated/prisma/client";
import { getPrisma } from "@/lib/db/prisma";
import type { SessionUser } from "@/server/auth/session";

/**
 * Pedidos que um prestador pode ver: os que ele pegou, e os abertos (ainda
 * sem prestador) do subsegmento e da cidade que ele atende.
 */
export function prestadorCanSeeWhere(prestadorId: number): Prisma.PedidoOrcamentoWhereInput {
  return {
    OR: [
      { prestadorId },
      {
        status: "aberto",
        prestadorId: null,
        subsegmento: {
          ativo: true,
          segmento: { ativo: true },
          prestadores: { some: { prestadorId } },
        },
        cidade: { prestadores: { some: { prestadorId } } },
      },
    ],
  };
}

/** Prestador ativo ligado ao usuário da sessão. */
export async function prestadorIdOf(user: SessionUser): Promise<number | null> {
  if (user.role !== "prestador") return null;
  const p = await getPrisma().prestador.findFirst({
    where: { userId: user.id, user: { active: true } },
    select: { id: true },
  });
  return p?.id ?? null;
}

/**
 * Filtro de pedidos que o usuário pode ver: donos veem tudo; o cliente, os
 * próprios; o prestador, os que lhe cabem. Ninguém mais.
 */
export async function pedidoAccessWhere(
  user: SessionUser,
): Promise<Prisma.PedidoOrcamentoWhereInput | null> {
  if (user.role === "dono") return {};
  if (user.role === "cliente") return { clienteId: user.id };
  const prestadorId = await prestadorIdOf(user);
  return prestadorId ? prestadorCanSeeWhere(prestadorId) : null;
}

export async function canViewPedido(user: SessionUser, pedidoId: number): Promise<boolean> {
  const where = await pedidoAccessWhere(user);
  if (!where) return false;
  const found = await getPrisma().pedidoOrcamento.count({
    where: { AND: [{ id: pedidoId }, where] },
  });
  return found === 1;
}
