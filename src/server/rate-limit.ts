import { getPrisma } from "@/lib/db/prisma";
import { hashToken } from "@/lib/tokens";

const CLEANUP_PROBABILITY = 0.02;
const CLEANUP_AGE_MS = 24 * 60 * 60 * 1000;

/** Chave de limite sem guardar o dado em claro (e-mail, IP). */
export function rateLimitKey(scope: string, value: string): string {
  return `${scope}:${hashToken(value.toLowerCase())}`;
}

/**
 * Limite por janela fixa, guardado no banco (vale com várias instâncias do app).
 * Devolve true se a ação pode seguir; false se estourou o limite.
 */
export async function consumeRateLimit(
  key: string,
  max: number,
  windowMs: number,
  now = new Date(),
): Promise<boolean> {
  const prisma = getPrisma();
  const windowStartLimit = new Date(now.getTime() - windowMs);
  // Uma única instrução atômica: cria, reinicia a janela vencida ou soma 1.
  const rows = await prisma.$queryRaw<{ count: number }[]>`
    INSERT INTO "reforma_facil"."limite_tentativas" ("key", "count", "window_start")
    VALUES (${key}, 1, ${now})
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE
        WHEN "limite_tentativas"."window_start" < ${windowStartLimit} THEN 1
        ELSE "limite_tentativas"."count" + 1
      END,
      "window_start" = CASE
        WHEN "limite_tentativas"."window_start" < ${windowStartLimit} THEN ${now}
        ELSE "limite_tentativas"."window_start"
      END
    RETURNING "count"
  `;
  // Limpeza de vez em quando das janelas antigas, para a tabela não crescer sem fim.
  if (Math.random() < CLEANUP_PROBABILITY) {
    const old = new Date(now.getTime() - CLEANUP_AGE_MS);
    await prisma.rateLimit.deleteMany({ where: { windowStart: { lt: old } } });
  }
  return (rows[0]?.count ?? Infinity) <= max;
}
