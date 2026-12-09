import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => import("@/test/next-mocks").then((m) => m.headersMock));
vi.mock("next/cache", () => import("@/test/next-mocks").then((m) => m.cacheMock));
vi.mock("@/server/auth/auth", () => import("@/test/next-mocks").then((m) => m.authMock));

import { createClientUser, createPasswordUser, resetDatabase } from "@/test/db";
import { redirectOf, setSessionUser } from "@/test/session-state";
import AbrirApp from "./page";

describe("/app (onde o aplicativo instalado abre)", () => {
  beforeEach(async () => {
    await resetDatabase();
  });

  it("sem sessão vai para a página inicial", async () => {
    setSessionUser(null);
    expect(await redirectOf(() => AbrirApp())).toBe("/");
  });

  it("cada papel cai na sua área", async () => {
    const prestador = await createPasswordUser({
      email: "p@exemplo.com",
      password: "senha-certa-123",
      role: "prestador",
    });
    const cliente = await createClientUser("c@exemplo.com");
    const dono = await createPasswordUser({ email: "d@exemplo.com", password: "senha-certa-123" });

    setSessionUser(prestador);
    expect(await redirectOf(() => AbrirApp())).toBe("/prestador");
    setSessionUser(cliente);
    expect(await redirectOf(() => AbrirApp())).toBe("/cliente");
    setSessionUser(dono);
    expect(await redirectOf(() => AbrirApp())).toBe("/donos");
  });
});
