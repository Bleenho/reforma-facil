import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => import("@/test/next-mocks").then((m) => m.headersMock));
vi.mock("next/cache", () => import("@/test/next-mocks").then((m) => m.cacheMock));
vi.mock("@/server/auth/auth", () => import("@/test/next-mocks").then((m) => m.authMock));

import { getPrisma } from "@/lib/db/prisma";
import { seedSegmentos } from "@/server/seed/segmentos";
import { createClientUser, createPasswordUser, resetDatabase } from "@/test/db";
import { redirectOf, setSessionUser } from "@/test/session-state";
import * as actions from "./actions";

const form = (data: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(data)) fd.set(k, v);
  return fd;
};

describe("actions de segmentos: só donos", () => {
  let ids: { dono: string; prestador: string; cliente: string };
  let segId: number;
  let subId: number;

  beforeEach(async () => {
    await resetDatabase();
    await seedSegmentos(getPrisma());
    segId = (await getPrisma().segmento.findFirstOrThrow({ where: { nome: "Reforma" } })).id;
    subId = (await getPrisma().subsegmento.findFirstOrThrow({ where: { nome: "Pintura" } })).id;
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

  const calls: [string, () => Promise<unknown>][] = [
    ["criar segmento", () => actions.createSegmentoAction({ error: null }, form({ nome: "Novo" }))],
    [
      "editar segmento",
      () => actions.updateSegmentoAction({ error: null }, form({ id: String(segId), nome: "X" })),
    ],
    [
      "desativar segmento",
      () =>
        actions.toggleSegmentoAction({ error: null }, form({ id: String(segId), ativo: "false" })),
    ],
    [
      "exigir aprovação da etapa",
      () =>
        actions.toggleAprovacaoEtapaAction(
          { error: null },
          form({ id: String(segId), exige: "true" }),
        ),
    ],
    [
      "mover segmento",
      () =>
        actions.moveSegmentoAction({ error: null }, form({ id: String(segId), direction: "down" })),
    ],
    [
      "criar subsegmento",
      () =>
        actions.createSubsegmentoAction(
          { error: null },
          form({ segmentoId: String(segId), nome: "Novo" }),
        ),
    ],
    [
      "editar subsegmento",
      () =>
        actions.updateSubsegmentoAction({ error: null }, form({ id: String(subId), nome: "X" })),
    ],
    [
      "desativar subsegmento",
      () =>
        actions.toggleSubsegmentoAction(
          { error: null },
          form({ id: String(subId), ativo: "false" }),
        ),
    ],
    [
      "mover subsegmento",
      () =>
        actions.moveSubsegmentoAction(
          { error: null },
          form({ id: String(subId), direction: "down" }),
        ),
    ],
    [
      "criar pergunta",
      () =>
        actions.createPerguntaAction(
          { error: null },
          form({ subsegmentoId: String(subId), texto: "Pergunta?", tipo: "texto_curto" }),
        ),
    ],
  ];

  it.each(calls)("%s: sem sessão vai para o login e nada muda", async (_name, run) => {
    setSessionUser(null);
    const before = await snapshot();
    expect(await redirectOf(run)).toBe("/entrar");
    expect(await snapshot()).toEqual(before);
  });

  it.each(calls)("%s: prestador e cliente são negados e nada muda", async (_name, run) => {
    for (const who of ["prestador", "cliente"] as const) {
      setSessionUser(ids[who]);
      const before = await snapshot();
      expect(await redirectOf(run)).toBe("/acesso-negado");
      expect(await snapshot()).toEqual(before);
    }
  });

  it("dono liga e desliga a aprovação da etapa pelo cliente no segmento", async () => {
    setSessionUser(ids.dono);
    expect(
      (await getPrisma().segmento.findUniqueOrThrow({ where: { id: segId } })).exigeAprovacaoEtapa,
    ).toBe(false);
    await actions.toggleAprovacaoEtapaAction(
      { error: null },
      form({ id: String(segId), exige: "true" }),
    );
    expect(
      (await getPrisma().segmento.findUniqueOrThrow({ where: { id: segId } })).exigeAprovacaoEtapa,
    ).toBe(true);
    await actions.toggleAprovacaoEtapaAction(
      { error: null },
      form({ id: String(segId), exige: "false" }),
    );
    expect(
      (await getPrisma().segmento.findUniqueOrThrow({ where: { id: segId } })).exigeAprovacaoEtapa,
    ).toBe(false);
  });

  it("dono consegue criar, desativar e reativar", async () => {
    setSessionUser(ids.dono);
    expect(
      await actions.createSegmentoAction({ error: null }, form({ nome: "Jardinagem" })),
    ).toMatchObject({
      ok: true,
    });
    expect(
      await actions.toggleSegmentoAction(
        { error: null },
        form({ id: String(segId), ativo: "false" }),
      ),
    ).toMatchObject({
      ok: true,
    });
    expect((await getPrisma().segmento.findUniqueOrThrow({ where: { id: segId } })).ativo).toBe(
      false,
    );
    await actions.toggleSegmentoAction({ error: null }, form({ id: String(segId), ativo: "true" }));
    expect((await getPrisma().segmento.findUniqueOrThrow({ where: { id: segId } })).ativo).toBe(
      true,
    );
    expect(await actions.createSegmentoAction({ error: null }, form({ nome: "" }))).toEqual({
      error: "Informe o nome.",
    });
  });
});

async function snapshot() {
  const prisma = getPrisma();
  const [segmentos, subsegmentos, perguntas] = await Promise.all([
    prisma.segmento.findMany({ orderBy: { id: "asc" } }),
    prisma.subsegmento.findMany({ orderBy: { id: "asc" } }),
    prisma.pergunta.findMany({ orderBy: { id: "asc" } }),
  ]);
  return JSON.stringify({ segmentos, subsegmentos, perguntas });
}
