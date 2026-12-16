import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => import("@/test/next-mocks").then((m) => m.headersMock));
vi.mock("next/cache", () => import("@/test/next-mocks").then((m) => m.cacheMock));
vi.mock("@/server/auth/auth", () => import("@/test/next-mocks").then((m) => m.authMock));

import { createClientUser, createPasswordUser, resetDatabase } from "@/test/db";
import { redirectOf, setSessionUser } from "@/test/session-state";
import ClienteConta from "./cliente/(area)/conta/page";
import TrocarSenha from "./trocar-senha/page";
import DonosComentarios from "./donos/comentarios/page";
import DonoPrestador from "./donos/prestadores/[id]/page";
import PerfilPrestador from "./perfil/prestador/[id]/page";
import PrestadorAvaliacoes from "./prestador/avaliacoes/page";
import PrestadorFila from "./prestador/fila/page";
import PrestadorMeusPedidos from "./prestador/meus-pedidos/page";
import PrestadorInicio from "./prestador/page";
import PrestadorPedido from "./prestador/pedidos/[id]/page";

describe("acesso às telas (checado no servidor)", () => {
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

  const sp = { searchParams: Promise.resolve({}) };
  const telasPrestador: [string, () => Promise<unknown>][] = [
    ["início do prestador", () => PrestadorInicio()],
    ["fila", () => PrestadorFila(sp)],
    ["meus pedidos", () => PrestadorMeusPedidos()],
    ["avaliações", () => PrestadorAvaliacoes(sp)],
    ["pedido do prestador", () => PrestadorPedido({ params: Promise.resolve({ id: "1" }) })],
  ];
  it.each(telasPrestador)(
    "%s: sem sessão vai ao login; dono e cliente são negados",
    async (_n, render) => {
      setSessionUser(null);
      expect(await redirectOf(render)).toBe("/entrar");
      for (const who of ["dono", "cliente"]) {
        setSessionUser(ids[who]!);
        expect(await redirectOf(render)).toBe("/acesso-negado");
      }
    },
  );

  const telasDonos: [string, () => Promise<unknown>][] = [
    [
      "tela do prestador (média e pedidos)",
      () =>
        DonoPrestador({ params: Promise.resolve({ id: "1" }), searchParams: Promise.resolve({}) }),
    ],
    ["moderação de comentários", () => DonosComentarios(sp)],
  ];
  it.each(telasDonos)("%s: só donos", async (_n, render) => {
    setSessionUser(null);
    expect(await redirectOf(render)).toBe("/entrar");
    for (const who of ["prestador", "cliente"]) {
      setSessionUser(ids[who]!);
      expect(await redirectOf(render)).toBe("/acesso-negado");
    }
  });

  it("perfil do prestador exige login", async () => {
    setSessionUser(null);
    expect(
      await redirectOf(() =>
        PerfilPrestador({
          params: Promise.resolve({ id: "1" }),
          searchParams: Promise.resolve({}),
        }),
      ),
    ).toBe("/cliente/entrar");
  });

  it("conta do cliente (criar ou trocar senha): sem sessão vai ao login do cliente; dono e prestador são negados", async () => {
    const render = () => ClienteConta({ searchParams: Promise.resolve({}) });
    setSessionUser(null);
    expect(await redirectOf(render)).toBe("/cliente/entrar");
    for (const who of ["dono", "prestador"]) {
      setSessionUser(ids[who]!);
      expect(await redirectOf(render)).toBe("/acesso-negado");
    }
  });

  it("trocar senha: sem sessão vai ao login; cliente com sessão é aceito (sem redirecionar)", async () => {
    setSessionUser(null);
    expect(await redirectOf(() => TrocarSenha())).toBe("/entrar");
    setSessionUser(ids.cliente!);
    expect(await redirectOf(() => TrocarSenha())).toBeNull();
  });
});
