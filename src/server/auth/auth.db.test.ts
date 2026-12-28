import { beforeEach, describe, expect, it } from "vitest";
import { createClientUser, createPasswordUser, resetDatabase } from "@/test/db";
import { canCreateSession, DISABLED_AUTH_PATHS, getAuth } from "./auth";

const BASE = "http://localhost:3000/api/auth";

describe("Better Auth", () => {
  beforeEach(resetDatabase);

  it.each(DISABLED_AUTH_PATHS)(
    "rota HTTP %s fica desligada (login e senha só pelas actions do app)",
    async (path) => {
      const res = await getAuth().handler(
        new Request(`${BASE}${path}`, {
          method: "POST",
          headers: { "content-type": "application/json", origin: "http://localhost:3000" },
          body: JSON.stringify({ email: "dono@exemplo.com", password: "senha-certa-123" }),
        }),
      );
      expect(res.status).toBe(404);
    },
  );

  it("cookie de sessão é httpOnly, SameSite=Lax e com expiração", async () => {
    await createPasswordUser({ email: "dono@exemplo.com", password: "senha-certa-123" });
    const res = await getAuth().api.signInEmail({
      body: { email: "dono@exemplo.com", password: "senha-certa-123", rememberMe: true },
      asResponse: true,
    });
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toMatch(/session_token=/);
    expect(cookie).toMatch(/HttpOnly/i);
    expect(cookie).toMatch(/SameSite=Lax/i);
    expect(cookie).toMatch(/Max-Age=\d+/i);
  });

  it("cadastro público por e-mail e senha está desligado também no servidor", async () => {
    await expect(
      getAuth().api.signUpEmail({
        body: { email: "novo@exemplo.com", password: "senha-certa-123", name: "Novo" },
      }),
    ).rejects.toThrow();
  });

  it("canCreateSession: senha vale para os três perfis; Google e link só para cliente", async () => {
    const dono = await createPasswordUser({ email: "d@exemplo.com", password: "senha-certa-123" });
    const prestador = await createPasswordUser({
      email: "p@exemplo.com",
      password: "senha-certa-123",
      role: "prestador",
    });
    const cliente = await createClientUser("c@exemplo.com");
    const inativo = await createPasswordUser({
      email: "i@exemplo.com",
      password: "senha-certa-123",
      role: "cliente",
      active: false,
    });
    for (const id of [dono, prestador, cliente]) {
      expect(await canCreateSession(id, "/sign-in/email")).toBe(true);
    }
    expect(await canCreateSession(cliente, "/magic-link/verify")).toBe(true);
    expect(await canCreateSession(cliente, "/callback/google")).toBe(true);
    expect(await canCreateSession(dono, "/magic-link/verify")).toBe(false);
    expect(await canCreateSession(prestador, "/callback/google")).toBe(false);
    expect(await canCreateSession(inativo, "/sign-in/email")).toBe(false);
  });
});
