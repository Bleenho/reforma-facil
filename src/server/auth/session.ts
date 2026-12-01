import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getPrisma } from "@/lib/db/prisma";
import { getAuth } from "./auth";
import { HOME_BY_ROLE, LOGIN_BY_ROLE, type Papel } from "./roles";

export type SessionUser = {
  id: string;
  name: string;
  email: string;
  role: Papel;
  mustChangePassword: boolean;
};

/**
 * Usuário da sessão, lido do servidor. Papel e situação vêm sempre do banco
 * (nunca do navegador); usuário desativado é tratado como sem sessão.
 */
export async function getSessionUser(requestHeaders?: Headers): Promise<SessionUser | null> {
  // Lê os cabeçalhos antes de tudo: marca a página como dinâmica (nunca pré-renderizada no build).
  const h = requestHeaders ?? (await headers());
  const session = await getAuth().api.getSession({ headers: h });
  if (!session) return null;
  const user = await getPrisma().user.findUnique({
    where: { id: session.user.id },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      mustChangePassword: true,
      active: true,
    },
  });
  if (!user || !user.active) return null;
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    mustChangePassword: user.mustChangePassword,
  };
}

type RoleArg = Papel | readonly Papel[];
const asList = (roles: RoleArg): readonly Papel[] => (typeof roles === "string" ? [roles] : roles);

export type AccessDecision =
  | { kind: "ok"; user: SessionUser }
  | { kind: "unauthenticated"; loginPath: string }
  | { kind: "must-change-password" }
  | { kind: "forbidden"; user: SessionUser };

/** Regra de acesso, sem efeitos: usada por páginas, actions e rotas de API. */
export function decideAccess(
  user: SessionUser | null,
  roles: RoleArg,
  options: { allowPendingPasswordChange?: boolean } = {},
): AccessDecision {
  const list = asList(roles);
  if (!user) return { kind: "unauthenticated", loginPath: LOGIN_BY_ROLE[list[0] ?? "dono"] };
  if (!list.includes(user.role)) return { kind: "forbidden", user };
  if (user.mustChangePassword && !options.allowPendingPasswordChange) {
    return { kind: "must-change-password" };
  }
  return { kind: "ok", user };
}

/**
 * Para páginas e server actions. Sem sessão: vai ao login do perfil.
 * Papel errado: tela de acesso negado. Troca de senha pendente: tela de troca.
 */
export async function requireRole(
  roles: RoleArg,
  options: { allowPendingPasswordChange?: boolean } = {},
): Promise<SessionUser> {
  const decision = decideAccess(await getSessionUser(), roles, options);
  switch (decision.kind) {
    case "ok":
      return decision.user;
    case "unauthenticated":
      redirect(decision.loginPath);
    case "must-change-password":
      redirect("/trocar-senha");
    case "forbidden":
      redirect("/acesso-negado");
  }
}

/** Para route handlers: devolve o usuário ou uma resposta 401/403 pronta. */
export async function requireRoleApi(
  request: Request,
  roles: RoleArg,
): Promise<{ user: SessionUser; response?: never } | { user?: never; response: Response }> {
  const decision = decideAccess(await getSessionUser(request.headers), roles);
  switch (decision.kind) {
    case "ok":
      return { user: decision.user };
    case "unauthenticated":
      return { response: Response.json({ erro: "Faça login." }, { status: 401 }) };
    case "must-change-password":
      return { response: Response.json({ erro: "Troque a senha primeiro." }, { status: 403 }) };
    case "forbidden":
      return { response: Response.json({ erro: "Acesso negado." }, { status: 403 }) };
  }
}

/** Token da sessão atual (só no servidor): para manter esta sessão ao derrubar as outras. */
export async function getCurrentSessionToken(): Promise<string | null> {
  const session = await getAuth().api.getSession({ headers: await headers() });
  return session?.session.token ?? null;
}

export function homeFor(user: SessionUser): string {
  return user.mustChangePassword ? "/trocar-senha" : HOME_BY_ROLE[user.role];
}
