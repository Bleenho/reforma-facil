import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => import("@/test/next-mocks").then((m) => m.headersMock));
vi.mock("next/cache", () => import("@/test/next-mocks").then((m) => m.cacheMock));
vi.mock("@/server/auth/auth", () => import("@/test/next-mocks").then((m) => m.authMock));

import { createClientUser, createPasswordUser, resetDatabase } from "@/test/db";
import { redirectOf, setSessionUser } from "@/test/session-state";
import DonosPage from "../page";
import DonoPedidoPage from "./[id]/page";
import DonosPedidosPage from "./page";

describe("telas dos donos: só o perfil dono (checado no servidor)", () => {
  let ids: Record<string, string>;
  beforeEach(async () => {
    await resetDatabase();
    ids = {
      dono: await createPasswordUser({ email: "dono@exemplo.com", password: "senha-certa-123" }),
      prestador: await createPasswordUser({
        email: "p@exemplo.com",
        password: "senha-certa-123",
        role: "prestador",
      }),
      cliente: await createClientUser("c@exemplo.com"),
    };
  });

  const pages: [string, () => Promise<unknown>][] = [
    ["painel", () => DonosPage({ searchParams: Promise.resolve({}) })],
    ["lista", () => DonosPedidosPage({ searchParams: Promise.resolve({}) })],
    ["detalhe", () => DonoPedidoPage({ params: Promise.resolve({ id: "1" }) })],
  ];

  it.each(pages)(
    "%s: sem sessão vai ao login; prestador e cliente são negados; dono abre",
    async (_n, render) => {
      setSessionUser(null);
      expect(await redirectOf(render)).toBe("/entrar");
      setSessionUser(ids.prestador!);
      expect(await redirectOf(render)).toBe("/acesso-negado");
      setSessionUser(ids.cliente!);
      expect(await redirectOf(render)).toBe("/acesso-negado");
      setSessionUser(ids.dono!);
      try {
        await render();
      } catch (error) {
        // O detalhe de um pedido que não existe dá 404, não redirecionamento.
        expect(String((error as { digest?: string }).digest ?? error)).toMatch(
          /NEXT_HTTP_ERROR_FALLBACK;404|NEXT_NOT_FOUND/,
        );
      }
    },
  );
});
