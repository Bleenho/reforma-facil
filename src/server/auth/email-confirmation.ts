import { getEmailSender } from "@/lib/email";
import { getPrisma } from "@/lib/db/prisma";
import { getServerEnv } from "@/lib/env";
import { generateToken, hashToken } from "@/lib/tokens";
import { consumeRateLimit, rateLimitKey } from "@/server/rate-limit";

/** O link de confirmação vale 24 horas e só funciona uma vez. */
export const CONFIRMATION_HOURS = 24;

export const INVALID_CONFIRMATION_ERROR =
  "Este link não vale mais: já foi usado, venceu ou está incompleto. Peça um novo dentro do app.";
export const RESEND_LIMIT_ERROR = "Muitos pedidos seguidos. Espere alguns minutos e tente de novo.";
export const RESEND_DONE = "Enviamos um novo link para o seu e-mail. Confira a caixa de entrada.";

const USER_LIMIT = { max: 3, windowMs: 15 * 60 * 1000 };
const IP_LIMIT = { max: 10, windowMs: 60 * 60 * 1000 };

/**
 * Só cliente ativo com senha cujo e-mail ainda não foi confirmado vê o aviso.
 * Quem entrou por Google ou link mágico já tem o e-mail confirmado.
 */
export async function precisaConfirmarEmail(userId: string): Promise<boolean> {
  const user = await getPrisma().user.findUnique({
    where: { id: userId },
    select: { role: true, active: true, emailVerified: true },
  });
  return Boolean(user && user.active && user.role === "cliente" && !user.emailVerified);
}

/** Gera o token (só o hash vai para o banco) e invalida os anteriores do usuário. */
export async function createEmailConfirmationToken(
  userId: string,
  now = new Date(),
): Promise<string> {
  const token = generateToken();
  const prisma = getPrisma();
  await prisma.$transaction([
    prisma.confirmacaoEmail.updateMany({ where: { userId, usedAt: null }, data: { usedAt: now } }),
    prisma.confirmacaoEmail.create({
      data: {
        userId,
        tokenHash: hashToken(token),
        expiresAt: new Date(now.getTime() + CONFIRMATION_HOURS * 60 * 60 * 1000),
      },
    }),
  ]);
  return token;
}

/** Token existe, não venceu e não foi usado. */
export async function findValidConfirmationToken(token: string, now = new Date()) {
  if (!token) return null;
  const record = await getPrisma().confirmacaoEmail.findUnique({
    where: { tokenHash: hashToken(token) },
    select: { id: true, userId: true, expiresAt: true, usedAt: true },
  });
  if (!record || record.usedAt || record.expiresAt <= now) return null;
  return record;
}

/** Cria o link e manda o e-mail de confirmação. Falha de envio não derruba quem chamou. */
export async function sendEmailConfirmation(userId: string, now = new Date()) {
  const user = await getPrisma().user.findUnique({
    where: { id: userId },
    select: { email: true, name: true, role: true, active: true, emailVerified: true },
  });
  if (!user || !user.active || user.role !== "cliente" || user.emailVerified) return;
  const token = await createEmailConfirmationToken(userId, now);
  const link = `${getServerEnv().APP_URL}/confirmar-email?token=${encodeURIComponent(token)}`;
  try {
    await getEmailSender().send({
      to: user.email,
      subject: "Confirme seu e-mail | De Forma Rápida",
      text: [
        `Olá, ${user.name}.`,
        "",
        `Para confirmar seu e-mail, abra o link abaixo. Ele vale por ${CONFIRMATION_HOURS} horas e só funciona uma vez.`,
        "",
        link,
        "",
        "Se você não criou uma conta no De Forma Rápida, ignore este e-mail e não toque no link.",
      ].join("\n"),
    });
  } catch {
    // Sem detalhes: a mensagem tem o token.
    console.error("Falha ao enviar o e-mail de confirmação.");
  }
}

export type ConfirmResult = { ok: true } | { ok: false; error: string };

/** Gasta o token (uso único, atômico) e marca o e-mail como confirmado. */
export async function confirmEmail(token: string, now = new Date()): Promise<ConfirmResult> {
  const record = await findValidConfirmationToken(token, now);
  if (!record) return { ok: false, error: INVALID_CONFIRMATION_ERROR };
  const done = await getPrisma().$transaction(async (tx) => {
    const claimed = await tx.confirmacaoEmail.updateMany({
      where: { id: record.id, usedAt: null, expiresAt: { gt: now }, user: { active: true } },
      data: { usedAt: now },
    });
    if (claimed.count !== 1) return false;
    await tx.user.update({ where: { id: record.userId }, data: { emailVerified: true } });
    return true;
  });
  return done ? { ok: true } : { ok: false, error: INVALID_CONFIRMATION_ERROR };
}

type Defer = (task: () => Promise<void>) => void | Promise<void>;

/**
 * Reenvio do link pelo próprio cliente logado (o id vem da sessão): 3 por
 * usuário a cada 15 minutos e 10 por IP por hora. O envio vai para `defer`.
 */
export async function requestEmailConfirmationResend(
  userId: string,
  ip: string,
  options: { now?: Date; defer?: Defer } = {},
): Promise<{ ok: true; message: string } | { ok: false; error: string }> {
  const now = options.now ?? new Date();
  const defer: Defer = options.defer ?? ((task) => task());
  const userOk = await consumeRateLimit(
    `confirm:user:${userId}`,
    USER_LIMIT.max,
    USER_LIMIT.windowMs,
    now,
  );
  const ipOk = await consumeRateLimit(
    rateLimitKey("confirm:ip", ip),
    IP_LIMIT.max,
    IP_LIMIT.windowMs,
    now,
  );
  if (!userOk || !ipOk) return { ok: false, error: RESEND_LIMIT_ERROR };
  if (!(await precisaConfirmarEmail(userId))) {
    return { ok: true, message: "Seu e-mail já está confirmado." };
  }
  await defer(() => sendEmailConfirmation(userId, now));
  return { ok: true, message: RESEND_DONE };
}
