import { getPrisma } from "@/lib/db/prisma";
import { getServerEnv } from "@/lib/env";
import { consumeRateLimit, rateLimitKey } from "@/server/rate-limit";
import { clientIpFrom } from "@/server/request";
import { getAuth } from "./auth";
import { hashPassword, normalizeEmail, verifyPassword } from "./password";
import { safeClientNext } from "./client-login";
import { HOME_BY_ROLE, isPasswordRole, type Papel } from "./roles";

/** Mesma mensagem para e-mail inexistente, senha errada, bloqueio e usuário inativo. */
export const LOGIN_ERROR =
  "E-mail ou senha incorretos. Depois de várias tentativas erradas, o acesso fica bloqueado por alguns minutos.";

export type LoginResult = { ok: true; redirectTo: string } | { ok: false; error: string };

const IP_MAX_ATTEMPTS = 30;
const IP_WINDOW_MS = 15 * 60 * 1000;

let dummyHash: Promise<string> | undefined;
/** Verifica uma senha fictícia para o tempo de resposta não revelar se o e-mail existe. */
async function spendPasswordTime(password: string) {
  dummyHash ??= hashPassword("senha-ficticia-so-para-igualar-o-tempo");
  await verifyPassword({ hash: await dummyHash, password });
}

/**
 * Reserva uma tentativa antes de conferir a senha (atômico). Assim, tentativas
 * em paralelo não ganham palpites a mais: cada uma recebe um número.
 * Devolve o número da tentativa, ou null se o usuário está bloqueado.
 */
async function reserveAttempt(userId: string, now: Date): Promise<number | null> {
  const rows = await getPrisma().$queryRaw<{ failed_login_count: number }[]>`
    UPDATE "reforma_facil"."usuario"
    SET "failed_login_count" = "failed_login_count" + 1, "bloqueado_ate" = NULL
    WHERE "id" = ${userId} AND ("bloqueado_ate" IS NULL OR "bloqueado_ate" <= ${now})
    RETURNING "failed_login_count"
  `;
  return rows[0]?.failed_login_count ?? null;
}

async function lockUser(userId: string, now: Date) {
  const env = getServerEnv();
  await getPrisma().user.update({
    where: { id: userId },
    data: {
      failedLoginCount: 0,
      lockedUntil: new Date(now.getTime() + env.LOGIN_LOCK_MINUTES * 60 * 1000),
    },
  });
}

/**
 * Login por e-mail e senha (donos, prestadores e clientes). O cookie de sessão é
 * gravado pelo Better Auth (plugin nextCookies) quando chamado numa server action.
 */
export async function loginWithPassword(
  input: { email: string; password: string },
  requestHeaders: Headers,
  now = new Date(),
  /** Restringe quem pode entrar por esta tela (ex.: só donos no login do MCP). */
  options: { onlyRoles?: readonly Papel[]; next?: string | null } = {},
): Promise<LoginResult> {
  const env = getServerEnv();
  const email = normalizeEmail(input.email);
  const password = input.password;
  const fail = { ok: false, error: LOGIN_ERROR } as const;
  if (!email || !password || email.length > 254 || password.length > 256) return fail;

  const ipKey = rateLimitKey("login:ip", clientIpFrom(requestHeaders));
  if (!(await consumeRateLimit(ipKey, IP_MAX_ATTEMPTS, IP_WINDOW_MS, now))) return fail;

  const prisma = getPrisma();
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, role: true, active: true, mustChangePassword: true },
  });
  const roleAllowed = user && (!options.onlyRoles || options.onlyRoles.includes(user.role));
  if (!user || !isPasswordRole(user.role) || !user.active || !roleAllowed) {
    await spendPasswordTime(password);
    return fail;
  }

  const attempt = await reserveAttempt(user.id, now);
  if (attempt === null) {
    await spendPasswordTime(password);
    return fail;
  }
  if (attempt > env.LOGIN_MAX_ATTEMPTS) {
    await lockUser(user.id, now);
    await spendPasswordTime(password);
    return fail;
  }

  try {
    await getAuth().api.signInEmail({
      body: { email, password, rememberMe: true },
      headers: requestHeaders,
    });
  } catch {
    if (attempt >= env.LOGIN_MAX_ATTEMPTS) await lockUser(user.id, now);
    return fail;
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { failedLoginCount: 0, lockedUntil: null },
  });
  if (user.mustChangePassword) return { ok: true, redirectTo: "/trocar-senha" };
  return {
    ok: true,
    redirectTo: user.role === "cliente" ? safeClientNext(options.next) : HOME_BY_ROLE[user.role],
  };
}
