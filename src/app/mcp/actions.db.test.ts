import { beforeEach, describe, expect, it, vi } from "vitest";

// Cabeçalhos da requisição simulada: o cookie de sessão muda por teste.
const state = vi.hoisted(() => ({ cookie: "" }));
vi.mock("next/headers", () => ({
  headers: async () => new Headers({ "x-real-ip": "10.0.0.9", cookie: state.cookie }),
  cookies: async () => ({ get: () => undefined, set: () => undefined, delete: () => undefined }),
}));
vi.mock("next/cache", () => import("@/test/next-mocks").then((m) => m.cacheMock));

import { LOGIN_ERROR } from "@/server/auth/login";
import { EXPIRED } from "@/server/mcp/oauth-flow";
import { getAuth } from "@/server/auth/auth";
import { createClientUser, createPasswordUser } from "@/test/db";
import { resetWithMcpResource, sessionCookie, startAuthorize } from "@/test/oauth";
import { redirectOf } from "@/test/session-state";
import { mcpConsentAction, mcpLoginAction } from "./actions";

const form = (data: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(data)) fd.set(k, v);
  return fd;
};

describe("telas do login OAuth do MCP", () => {
  beforeEach(async () => {
    await resetWithMcpResource();
    state.cookie = "";
    await createPasswordUser({ email: "dono@exemplo.com", password: "senha-certa-123" });
    await createPasswordUser({
      email: "pintor@exemplo.com",
      password: "senha-certa-123",
      role: "prestador",
    });
  });

  it("sem sessão, o /oauth2/authorize manda para /mcp/entrar com o pedido assinado", async () => {
    const { next, signedQuery } = await startAuthorize();
    expect(next.pathname).toBe("/mcp/entrar");
    expect(signedQuery).toContain("sig=");
  });

  it("login do MCP recusa pedido sem assinatura válida", async () => {
    const out = await mcpLoginAction(
      { error: null },
      form({
        oauth_query: "client_id=x&sig=falsa",
        email: "dono@exemplo.com",
        password: "senha-certa-123",
      }),
    );
    expect(out).toEqual({ error: EXPIRED });
  });

  it("login do MCP: prestador recebe a mesma mensagem de erro (só donos)", async () => {
    const { signedQuery } = await startAuthorize();
    const out = await mcpLoginAction(
      { error: null },
      form({ oauth_query: signedQuery, email: "pintor@exemplo.com", password: "senha-certa-123" }),
    );
    expect(out).toEqual({ error: LOGIN_ERROR });
  });

  it("login do MCP: dono volta ao /oauth2/authorize com o pedido original", async () => {
    const { signedQuery, clientId } = await startAuthorize();
    const to = await redirectOf(() =>
      mcpLoginAction(
        { error: null },
        form({ oauth_query: signedQuery, email: "dono@exemplo.com", password: "senha-certa-123" }),
      ),
    );
    expect(to).toMatch(/^\/api\/auth\/oauth2\/authorize\?/);
    const params = new URLSearchParams(to!.split("?")[1]);
    expect(params.get("client_id")).toBe(clientId);
    expect(params.has("sig")).toBe(false);
  });

  it("autorizar: dono recebe o código", async () => {
    state.cookie = await sessionCookie("dono@exemplo.com", "senha-certa-123");
    const { next, signedQuery } = await startAuthorize(state.cookie);
    expect(next.pathname).toBe("/mcp/autorizar");
    const to = await redirectOf(() =>
      mcpConsentAction({ error: null }, form({ oauth_query: signedQuery, decisao: "autorizar" })),
    );
    expect(new URL(to!).searchParams.get("code")).toBeTruthy();
  });

  it("autorizar: quem não é dono só consegue recusar (access_denied)", async () => {
    state.cookie = await sessionCookie("pintor@exemplo.com", "senha-certa-123");
    const { signedQuery } = await startAuthorize(state.cookie);
    const to = await redirectOf(() =>
      mcpConsentAction({ error: null }, form({ oauth_query: signedQuery, decisao: "autorizar" })),
    );
    const url = new URL(to!);
    expect(url.searchParams.get("error")).toBe("access_denied");
    expect(url.searchParams.has("code")).toBe(false);
  });

  it("autorizar: cliente (sessão por link mágico) não recebe código", async () => {
    const userId = await createClientUser("cliente@exemplo.com");
    const ctx = await getAuth().$context;
    const session = await ctx.internalAdapter.createSession(userId);
    state.cookie = `better-auth.session_token=${session.token}`;
    const { signedQuery } = await startAuthorize();
    let to: string | null = null;
    let out: unknown = null;
    to = await redirectOf(async () => {
      out = await mcpConsentAction(
        { error: null },
        form({ oauth_query: signedQuery, decisao: "autorizar" }),
      );
    });
    if (to) expect(new URL(to).searchParams.has("code")).toBe(false);
    else expect(out).toMatchObject({ error: expect.any(String) });
  });

  it("autorizar: dono com troca de senha pendente não autoriza", async () => {
    await createPasswordUser({
      email: "novo@exemplo.com",
      password: "senha-certa-123",
      mustChangePassword: true,
    });
    state.cookie = await sessionCookie("novo@exemplo.com", "senha-certa-123");
    const { signedQuery } = await startAuthorize(state.cookie);
    const to = await redirectOf(() =>
      mcpConsentAction({ error: null }, form({ oauth_query: signedQuery, decisao: "autorizar" })),
    );
    expect(new URL(to!).searchParams.get("error")).toBe("access_denied");
  });

  it("login do MCP: dono com troca de senha pendente vai trocar a senha", async () => {
    await createPasswordUser({
      email: "novo@exemplo.com",
      password: "senha-certa-123",
      mustChangePassword: true,
    });
    const { signedQuery } = await startAuthorize();
    const to = await redirectOf(() =>
      mcpLoginAction(
        { error: null },
        form({ oauth_query: signedQuery, email: "novo@exemplo.com", password: "senha-certa-123" }),
      ),
    );
    expect(to).toBe("/trocar-senha");
  });

  it("autorizar sem sessão: pede para conectar de novo", async () => {
    const { signedQuery } = await startAuthorize();
    const out = await mcpConsentAction(
      { error: null },
      form({ oauth_query: signedQuery, decisao: "autorizar" }),
    );
    expect(out.error).toMatch(/sessão terminou/);
  });
});
