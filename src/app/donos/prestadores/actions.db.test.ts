import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => import("@/test/next-mocks").then((m) => m.headersMock));
vi.mock("next/cache", () => import("@/test/next-mocks").then((m) => m.cacheMock));
vi.mock("@/server/auth/auth", () => import("@/test/next-mocks").then((m) => m.authMock));

import { getPrisma } from "@/lib/db/prisma";
import { createPrestador } from "@/server/prestadores/prestadores";
import { createClientUser, createPasswordUser, resetDatabase } from "@/test/db";
import { redirectOf, setSessionUser } from "@/test/session-state";
import * as actions from "./actions";

const form = (data: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(data)) fd.set(k, v);
  return fd;
};

const dados = {
  nome: "Maria",
  email: "maria@exemplo.com",
  telefone: "11987654321",
  documento: "52998224725",
};

describe("actions de prestadores: só donos", () => {
  let ids: { dono: string; prestador: string; cliente: string };
  let prestadorId: number;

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
    const created = await createPrestador({ ...dados, email: "outro@exemplo.com" });
    if (!created.ok) throw new Error("setup");
    prestadorId = created.data.id;
  });

  const id = () => String(prestadorId);
  const calls: [string, () => Promise<unknown>][] = [
    ["criar", () => actions.createPrestadorAction({ error: null }, form(dados))],
    ["editar", () => actions.updatePrestadorAction({ error: null }, form({ ...dados, id: id() }))],
    [
      "desativar",
      () => actions.togglePrestadorAction({ error: null }, form({ id: id(), ativo: "false" })),
    ],
    [
      "adicionar cidade",
      () =>
        actions.addCidadeAction({ error: null }, form({ id: id(), cidade: "Santos", uf: "SP" })),
    ],
    [
      "remover cidade",
      () => actions.removeCidadeAction({ error: null }, form({ id: id(), cidadeId: "1" })),
    ],
    ["gerar convite", () => actions.createInviteAction({ error: null }, form({ id: id() }))],
  ];

  it.each(calls)(
    "%s: sem sessão vai para o login; prestador e cliente são negados; nada muda",
    async (_n, run) => {
      const before = await snapshot();
      setSessionUser(null);
      expect(await redirectOf(run)).toBe("/entrar");
      for (const who of ["prestador", "cliente"] as const) {
        setSessionUser(ids[who]);
        expect(await redirectOf(run)).toBe("/acesso-negado");
      }
      expect(await snapshot()).toEqual(before);
    },
  );

  it("dono cadastra (vai para a tela do prestador) e gera convite", async () => {
    setSessionUser(ids.dono);
    const target = await redirectOf(() =>
      actions.createPrestadorAction({ error: null }, form(dados)),
    );
    expect(target).toMatch(/^\/donos\/prestadores\/\d+\?novo=1$/);
    const invite = await actions.createInviteAction({ error: null }, form({ id: id() }));
    expect(invite.link).toMatch(/\/convite\/[\w-]{30,}$/);
    const stored = await getPrisma().convitePrestador.findFirstOrThrow();
    expect(stored.createdById).toBe(ids.dono);
  });
});

async function snapshot() {
  const prisma = getPrisma();
  const [prestadores, users, cidades, convites, vinculos] = await Promise.all([
    prisma.prestador.findMany({ orderBy: { id: "asc" } }),
    prisma.user.findMany({
      orderBy: { id: "asc" },
      select: { id: true, name: true, active: true },
    }),
    prisma.cidade.findMany(),
    prisma.convitePrestador.findMany(),
    prisma.prestadorCidade.findMany(),
  ]);
  return JSON.stringify({ prestadores, users, cidades, convites, vinculos });
}
