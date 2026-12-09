import { z } from "zod";
import { getPrisma } from "@/lib/db/prisma";
import { getPushSender, isPushServiceUrl } from "@/lib/push";
import { sendPushToUser } from "@/server/avisos/push";
import { consumeRateLimit } from "@/server/rate-limit";

/** Aparelhos por usuário: passou disso, o mais antigo sai. */
export const MAX_APARELHOS = 10;
const INSCRICAO_LIMITE = { max: 20, windowMs: 60 * 60 * 1000 };
const TESTE_LIMITE = { max: 5, windowMs: 10 * 60 * 1000 };

const base64url = (max: number) =>
  z
    .string()
    .min(8)
    .max(max)
    .regex(/^[A-Za-z0-9_-]+=*$/);

/** O que o navegador devolve em pushManager.subscribe(), mais um resumo do aparelho. */
export const inscricaoSchema = z.object({
  endpoint: z
    .url({ protocol: /^https$/ })
    .max(1000)
    .refine(isPushServiceUrl),
  keys: z.object({ p256dh: base64url(200), auth: base64url(100) }),
  aparelho: z.string().trim().max(60).optional(),
});

export type Resultado<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

/**
 * Guarda o aparelho para o usuário da sessão. O endpoint é único: o mesmo
 * aparelho inscrito de novo só atualiza; se outra pessoa entrar no mesmo
 * navegador (mesmo endpoint e mesmas chaves), as notificações passam a ser
 * dela. Com chaves diferentes, não: quem só soubesse o endpoint de outra
 * pessoa não consegue desviar as notificações dela.
 */
export async function inscrever(userId: string, input: unknown): Promise<Resultado> {
  if (!getPushSender()) return { ok: false, error: "Notificações ainda não estão disponíveis." };
  const parsed = inscricaoSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Não foi possível ativar neste aparelho." };
  if (
    !(await consumeRateLimit(
      `push:inscrever:${userId}`,
      INSCRICAO_LIMITE.max,
      INSCRICAO_LIMITE.windowMs,
    ))
  ) {
    return { ok: false, error: "Muitas tentativas. Espere um pouco e tente de novo." };
  }
  const { endpoint, keys, aparelho } = parsed.data;
  const prisma = getPrisma();
  const dados = { userId, p256dh: keys.p256dh, auth: keys.auth, aparelho: aparelho || null };
  // Atualiza só se já é desta pessoa ou se as chaves conferem (decidido no banco).
  const atualizada = await prisma.pushInscricao.updateMany({
    where: { endpoint, OR: [{ userId }, { p256dh: keys.p256dh, auth: keys.auth }] },
    data: dados,
  });
  if (atualizada.count === 0) {
    try {
      await prisma.pushInscricao.create({ data: { ...dados, endpoint } });
    } catch (error) {
      // Endpoint já existe com outra pessoa e outras chaves: recusa.
      if ((error as { code?: string }).code !== "P2002") throw error;
      return { ok: false, error: "Não foi possível ativar neste aparelho." };
    }
  }
  const antigas = await prisma.pushInscricao.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    skip: MAX_APARELHOS,
    select: { id: true },
  });
  if (antigas.length) {
    await prisma.pushInscricao.deleteMany({ where: { id: { in: antigas.map((a) => a.id) } } });
  }
  return { ok: true, data: undefined };
}

/** Para de mandar para este aparelho (só se a inscrição é de quem pede). */
export async function cancelar(userId: string, input: unknown): Promise<Resultado> {
  const parsed = z.object({ endpoint: z.string().max(1000) }).safeParse(input);
  if (!parsed.success) return { ok: false, error: "Aparelho inválido." };
  await getPrisma().pushInscricao.deleteMany({ where: { userId, endpoint: parsed.data.endpoint } });
  return { ok: true, data: undefined };
}

/** Notificação de teste para todos os aparelhos do usuário. Devolve quantos receberam. */
export async function testar(userId: string): Promise<Resultado<{ aparelhos: number }>> {
  if (!getPushSender()) return { ok: false, error: "Notificações ainda não estão disponíveis." };
  if (!(await consumeRateLimit(`push:teste:${userId}`, TESTE_LIMITE.max, TESTE_LIMITE.windowMs))) {
    return { ok: false, error: "Você já testou várias vezes. Espere alguns minutos." };
  }
  const aparelhos = await sendPushToUser(userId, {
    title: "Tudo certo!",
    body: "As notificações do De Forma Rápida estão chegando neste aparelho.",
    url: "/app",
    tag: "teste",
  });
  if (aparelhos === 0) {
    return {
      ok: false,
      error: "Nenhum aparelho recebeu. Ative as notificações neste aparelho e tente de novo.",
    };
  }
  return { ok: true, data: { aparelhos } };
}
