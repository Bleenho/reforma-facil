import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { nextCookies } from "better-auth/next-js";
import { magicLink } from "better-auth/plugins/magic-link";
import { jwt } from "better-auth/plugins/jwt";
import { mcp } from "@better-auth/mcp";
import { cimd } from "@better-auth/cimd";
import { fetchClientMetadataResource } from "@better-auth/cimd/node";
import { isAllowedMcpRedirect } from "@/server/mcp/redirects";
import { getPrisma } from "@/lib/db/prisma";
import { getServerEnv } from "@/lib/env";
import { sendClientMagicLink } from "./client-login";
import { hashPassword, PASSWORD_MAX_LENGTH, PASSWORD_MIN_LENGTH, verifyPassword } from "./password";
import { isPasswordRole } from "./roles";

/**
 * Rotas HTTP do Better Auth que ficam desligadas. Login por senha, troca e
 * redefinição de senha passam só pelas server actions do app, que aplicam
 * o limite de tentativas, o papel e a política de senha.
 */
export const DISABLED_AUTH_PATHS = [
  "/sign-up/email",
  "/sign-in/email",
  "/sign-in/username",
  "/change-password",
  "/set-password",
  "/request-password-reset",
  "/forget-password",
  "/reset-password",
  "/change-email",
  "/update-user",
  "/delete-user",
  "/link-social",
  "/unlink-account",
  "/verify-password",
  "/list-sessions",
  "/revoke-session",
  "/revoke-sessions",
  "/revoke-other-sessions",
  "/update-session",
  "/list-accounts",
  "/account-info",
  "/get-access-token",
  "/refresh-token",
  "/send-verification-email",
  "/verify-email",
  "/delete-user/callback",
  // Link mágico: o pedido do link passa só pela action do app (limite e resposta neutra).
  // A verificação (/magic-link/verify) fica ligada: é o link que o cliente clica.
  "/sign-in/magic-link",
  // Token JWT da sessão do navegador (plugin jwt): o app não usa. Os tokens do MCP
  // saem só pelo fluxo OAuth (/oauth2/token).
  "/token",
  // Gestão de clientes e consentimentos OAuth pelo navegador: o app não usa. Os
  // clientes MCP se registram por /oauth2/register; o resto fica fechado.
  "/oauth2/create-client",
  "/oauth2/get-client",
  "/oauth2/get-clients",
  "/oauth2/update-client",
  "/oauth2/delete-client",
  "/oauth2/client/rotate-secret",
  "/oauth2/public-client-prelogin",
  "/oauth2/get-consent",
  "/oauth2/get-consents",
  "/oauth2/update-consent",
  "/oauth2/delete-consent",
  "/admin/oauth2/create-client",
  "/admin/oauth2/update-client",
  "/admin/oauth2/resources",
];

/** Telas do login OAuth do MCP dos donos. */
export const MCP_LOGIN_PAGE = "/mcp/entrar";
export const MCP_CONSENT_PAGE = "/mcp/autorizar";

/** Endereço do MCP dos donos. Os tokens de acesso só valem para ele. */
export function mcpResourceUrl(baseURL: string): string {
  return new URL("/api/mcp", baseURL).toString();
}

/** Login com Google só existe se as credenciais estiverem configuradas. */
const GOOGLE_PATHS = ["/sign-in/social", "/callback/google"];

/**
 * Quem pode ganhar sessão por qual caminho. Senha: donos, prestadores e clientes.
 * Google e link mágico (e qualquer outro caminho): só clientes. Usuário
 * inativo: nunca. Defesa extra: mesmo que um link ou conta Google chegue a um
 * dono ou prestador, a sessão não é criada.
 */
export async function canCreateSession(userId: string, path: string | undefined): Promise<boolean> {
  const user = await getPrisma().user.findUnique({
    where: { id: userId },
    select: { role: true, active: true },
  });
  if (!user || !user.active) return false;
  if (path === "/sign-in/email") return isPasswordRole(user.role);
  return user.role === "cliente";
}

function createAuth() {
  const env = getServerEnv();
  const baseURL = env.BETTER_AUTH_URL ?? env.APP_URL;
  const googleEnabled = Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET);
  return betterAuth({
    appName: "De Forma Rápida",
    baseURL,
    secret: env.BETTER_AUTH_SECRET ?? "segredo-so-para-desenvolvimento-e-testes-0000",
    database: prismaAdapter(getPrisma(), { provider: "postgresql" }),
    disabledPaths: googleEnabled ? DISABLED_AUTH_PATHS : [...DISABLED_AUTH_PATHS, ...GOOGLE_PATHS],
    socialProviders: googleEnabled
      ? {
          google: {
            clientId: env.GOOGLE_CLIENT_ID!,
            clientSecret: env.GOOGLE_CLIENT_SECRET!,
            prompt: "select_account",
          },
        }
      : undefined,
    databaseHooks: {
      user: {
        update: {
          // O Better Auth já apaga contas (inclusive a senha) e sessões de uma conta não
          // confirmada quando o dono do e-mail prova a posse pelo link mágico. Aqui
          // também caem os links pendentes (redefinição e confirmação) criados antes.
          after: async (user, ctx) => {
            if (ctx?.path !== "/magic-link/verify" || !user?.emailVerified) return;
            const prisma = getPrisma();
            await prisma.$transaction([
              prisma.passwordResetToken.deleteMany({ where: { userId: user.id } }),
              prisma.confirmacaoEmail.deleteMany({ where: { userId: user.id } }),
            ]);
          },
        },
      },
      session: {
        create: {
          before: async (session, ctx) => {
            if (!(await canCreateSession(session.userId, ctx?.path))) return false;
          },
        },
      },
    },
    emailAndPassword: {
      enabled: true,
      disableSignUp: true,
      minPasswordLength: PASSWORD_MIN_LENGTH,
      maxPasswordLength: PASSWORD_MAX_LENGTH,
      password: { hash: hashPassword, verify: verifyPassword },
    },
    user: {
      additionalFields: {
        // input: false — nunca vem do navegador.
        role: { type: "string", input: false, defaultValue: "cliente" },
        mustChangePassword: { type: "boolean", input: false, defaultValue: false },
        active: { type: "boolean", input: false, defaultValue: true },
      },
    },
    account: {
      // Uma conta Google nunca se liga a um dono ou prestador com o mesmo e-mail.
      accountLinking: { enabled: false },
    },
    session: {
      expiresIn: 60 * 60 * 24 * 7, // 7 dias
      updateAge: 60 * 60 * 24, // renova uma vez por dia de uso
    },
    advanced: {
      useSecureCookies: env.NODE_ENV === "production",
      defaultCookieAttributes: { httpOnly: true, sameSite: "lax" },
      database: { generateId: () => crypto.randomUUID() },
    },
    plugins: [
      magicLink({
        expiresIn: env.MAGIC_LINK_MINUTES * 60,
        storeToken: "hashed",
        sendMagicLink: ({ email, url }) => sendClientMagicLink(email, url),
      }),
      // MCP dos donos: o app vira servidor OAuth. Tokens JWT ligados ao endereço
      // /api/mcp. Quem pode usar (só dono ativo) é checado em /api/mcp a cada chamada.
      jwt({ disableSettingJwtHeader: true }),
      mcp({
        loginPage: MCP_LOGIN_PAGE,
        consentPage: MCP_CONSENT_PAGE,
        resource: mcpResourceUrl(baseURL),
        // Clientes MCP antigos (registro dinâmico). Registrar um cliente não dá acesso:
        // ainda é preciso um dono entrar com e-mail e senha e autorizar.
        allowDynamicClientRegistration: true,
        allowUnauthenticatedClientRegistration: true,
        clientRegistrationDefaultApplicationType: "infer",
        // Só devolve o código para os aplicativos do Claude ou para o próprio computador.
        validateRedirectUri: (uri, _registered, defaultResult) =>
          defaultResult && isAllowedMcpRedirect(uri),
        grantTypes: ["authorization_code", "refresh_token"],
        accessTokenExpiresIn: 60 * 60, // 1 hora
        refreshTokenExpiresIn: 60 * 60 * 24 * 30, // 30 dias
      }),
      cimd({ fetchClientMetadataResource, metadataProfile: "mcp-2026-07-28" }),
      // nextCookies precisa ser o último.
      nextCookies(),
    ],
  });
}

type Auth = ReturnType<typeof createAuth>;
const globalForAuth = globalThis as unknown as { auth?: Auth };

/** Instância do Better Auth, criada na primeira chamada (o build não tem banco). */
export function getAuth(): Auth {
  globalForAuth.auth ??= createAuth();
  return globalForAuth.auth;
}
