import { getEmailSender } from "@/lib/email";
import { getPrisma } from "@/lib/db/prisma";
import { getServerEnv } from "@/lib/env";
import { consumeRateLimit, rateLimitKey } from "@/server/rate-limit";
import { normalizeEmail } from "./password";

export const MAGIC_LINK_SENT =
  "Pronto! Se o e-mail estiver certo, você vai receber um link para entrar. Confira sua caixa de entrada (e o spam).";

const IP_LIMIT = { max: 10, windowMs: 60 * 60 * 1000 };
const EMAIL_LIMIT = { max: 3, windowMs: 15 * 60 * 1000 };

/**
 * Destino depois do login do cliente: só caminhos internos da área do cliente
 * ou do pedido (nada de redirecionar para outro site).
 */
export function safeClientNext(next: string | null | undefined): string {
  if (!next || next.length > 300) return "/cliente";
  if (!next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return "/cliente";
  if (!/^\/(cliente|orcamento)(\/|\?|$)/.test(next)) return "/cliente";
  return next;
}

/**
 * Envio do link mágico (chamado pelo Better Auth). Só para clientes: e-mail de
 * dono ou prestador, ou de usuário inativo, não recebe nada (e a sessão também
 * seria recusada pelo hook de sessão).
 */
export async function sendClientMagicLink(emailInput: string, url: string) {
  const email = normalizeEmail(emailInput);
  const user = await getPrisma().user.findUnique({
    where: { email },
    select: { role: true, active: true },
  });
  if (user && (user.role !== "cliente" || !user.active)) return;
  const minutes = getServerEnv().MAGIC_LINK_MINUTES;
  try {
    await getEmailSender().send({
      to: email,
      subject: "Seu link para entrar | Reforma Rápida Brasil",
      text: [
        "Olá!",
        "",
        `Para entrar no Reforma Rápida Brasil, abra o link abaixo. Ele vale por ${minutes} minutos e só funciona uma vez.`,
        "",
        url,
        "",
        "Se você não pediu, ignore este e-mail.",
      ].join("\n"),
    });
  } catch {
    console.error("Falha ao enviar o link mágico.");
  }
}

type Defer = (task: () => Promise<void>) => void | Promise<void>;

/**
 * Pedido do link mágico pelo cliente. Resposta sempre igual; limite por IP e
 * por e-mail; o envio vai para `defer` (after() na action) para o tempo de
 * resposta não revelar nada.
 */
export async function requestClientMagicLink(
  emailInput: string,
  ip: string,
  next: string | null,
  options: {
    now?: Date;
    defer?: Defer;
    sendLink: (email: string, callbackURL: string) => Promise<unknown>;
  },
) {
  const now = options.now ?? new Date();
  const defer: Defer = options.defer ?? ((task) => task());
  const email = normalizeEmail(emailInput);
  const result = { message: MAGIC_LINK_SENT, error: null as string | null };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
    return { message: null, error: "Informe um e-mail válido." };
  }
  const ipOk = await consumeRateLimit(
    rateLimitKey("magic:ip", ip),
    IP_LIMIT.max,
    IP_LIMIT.windowMs,
    now,
  );
  const emailOk = await consumeRateLimit(
    rateLimitKey("magic:email", email),
    EMAIL_LIMIT.max,
    EMAIL_LIMIT.windowMs,
    now,
  );
  if (!ipOk || !emailOk) return result;

  const callbackURL = safeClientNext(next);
  await defer(async () => {
    try {
      await options.sendLink(email, callbackURL);
    } catch {
      console.error("Falha ao gerar o link mágico.");
    }
  });
  return result;
}
