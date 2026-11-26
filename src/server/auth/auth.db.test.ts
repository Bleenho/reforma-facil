import { beforeEach, describe, expect, it } from "vitest";
import { createPasswordUser, resetDatabase } from "@/test/db";
import { DISABLED_AUTH_PATHS, getAuth } from "./auth";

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
});
