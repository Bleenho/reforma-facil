import { beforeEach, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db/prisma";
import { seedSegmentos } from "@/server/seed/segmentos";
import { resetDatabase } from "@/test/db";
import {
  createPergunta,
  createSegmento,
  createSubsegmento,
  findActiveSubsegmentoBySlug,
  listActiveCatalog,
  listActivePerguntas,
  move,
  setPerguntaAtiva,
  setSegmentoAtivo,
  setSubsegmentoAtivo,
  updatePergunta,
  updateSegmento,
} from "./catalog";

describe("seed dos segmentos", () => {
  beforeEach(resetDatabase);

  it("cria 4 segmentos e 16 subsegmentos, e rodar de novo não duplica", async () => {
    const first = await seedSegmentos(getPrisma());
    expect(first).toEqual({ segmentosCriados: 4, subsegmentosCriados: 16 });
    const second = await seedSegmentos(getPrisma());
    expect(second).toEqual({ segmentosCriados: 0, subsegmentosCriados: 0 });

    const segs = await getPrisma().segmento.findMany({
      orderBy: { ordem: "asc" },
      include: { _count: { select: { subsegmentos: true } } },
    });
    expect(segs.map((s) => [s.nome, s._count.subsegmentos])).toEqual([
      ["Reforma", 14],
      ["Limpeza", 2],
      ["Frete", 0],
      ["Guincho", 0],
    ]);
    const alvenaria = await getPrisma().subsegmento.findFirstOrThrow({
      where: { nome: "Alvenaria" },
    });
    expect(alvenaria.descricao).toBe("pedreiro, muro, construção");
    expect(alvenaria.slug).toBe("alvenaria");
  });

  it("não reativa nem reordena o que os donos mudaram", async () => {
    await seedSegmentos(getPrisma());
    const pintura = await getPrisma().subsegmento.findFirstOrThrow({ where: { nome: "Pintura" } });
    await getPrisma().subsegmento.update({
      where: { id: pintura.id },
      data: { ativo: false, ordem: 99 },
    });
    await seedSegmentos(getPrisma());
    const again = await getPrisma().subsegmento.findUniqueOrThrow({ where: { id: pintura.id } });
    expect(again.ativo).toBe(false);
    expect(again.ordem).toBe(99);
  });
});

describe("catálogo", () => {
  beforeEach(resetDatabase);

  it("cria e edita segmento; recusa nome vazio e duplicado", async () => {
    const created = await createSegmento({ nome: "  Jardinagem  ", descricao: "" });
    expect(created.ok).toBe(true);
    const seg = await getPrisma().segmento.findFirstOrThrow();
    expect(seg).toMatchObject({
      nome: "Jardinagem",
      slug: "jardinagem",
      descricao: null,
      ativo: true,
    });

    expect(await createSegmento({ nome: "" })).toEqual({ ok: false, error: "Informe o nome." });
    expect(await createSegmento({ nome: "Jardinagem" })).toEqual({
      ok: false,
      error: "Já existe um segmento com esse nome.",
    });
    expect((await updateSegmento(seg.id, { nome: "Paisagismo" })).ok).toBe(true);
    expect((await getPrisma().segmento.findUniqueOrThrow({ where: { id: seg.id } })).slug).toBe(
      "paisagismo",
    );
  });

  it("subsegmento: nome único dentro do segmento, mas pode repetir em outro", async () => {
    const a = await createSegmento({ nome: "A" });
    const b = await createSegmento({ nome: "B" });
    if (!a.ok || !b.ok) throw new Error("setup");
    expect((await createSubsegmento(a.data.id, { nome: "Normal" })).ok).toBe(true);
    expect(await createSubsegmento(a.data.id, { nome: "Normal" })).toEqual({
      ok: false,
      error: "Já existe um subsegmento com esse nome neste segmento.",
    });
    expect((await createSubsegmento(b.data.id, { nome: "Normal" })).ok).toBe(true);
    expect((await createSubsegmento(9999, { nome: "X" })).ok).toBe(false);
  });

  it("desativar não exclui; segmento inativo esconde os subsegmentos dele do público", async () => {
    await seedSegmentos(getPrisma());
    const limpeza = await getPrisma().segmento.findUniqueOrThrow({ where: { nome: "Limpeza" } });
    const pintura = await getPrisma().subsegmento.findFirstOrThrow({ where: { nome: "Pintura" } });

    await setSubsegmentoAtivo(pintura.id, false);
    await setSegmentoAtivo(limpeza.id, false);

    const catalog = await listActiveCatalog();
    expect(catalog.map((s) => s.nome)).toEqual(["Reforma", "Frete", "Guincho"]);
    expect(catalog[0]!.subsegmentos.map((s) => s.nome)).not.toContain("Pintura");
    expect(await findActiveSubsegmentoBySlug("limpeza", "pos-obra")).toBeNull();
    expect(await findActiveSubsegmentoBySlug("reforma", "pintura")).toBeNull();
    expect(await findActiveSubsegmentoBySlug("reforma", "eletrica")).not.toBeNull();

    // Reativar o segmento traz os subsegmentos como estavam.
    await setSegmentoAtivo(limpeza.id, true);
    expect(await findActiveSubsegmentoBySlug("limpeza", "pos-obra")).not.toBeNull();
    expect(await getPrisma().subsegmento.count()).toBe(16);
  });

  it("muda a ordem com os vizinhos", async () => {
    await seedSegmentos(getPrisma());
    const frete = await getPrisma().segmento.findUniqueOrThrow({ where: { nome: "Frete" } });
    await move("segmento", frete.id, "up");
    const order = (await getPrisma().segmento.findMany({ orderBy: { ordem: "asc" } })).map(
      (s) => s.nome,
    );
    expect(order).toEqual(["Reforma", "Frete", "Limpeza", "Guincho"]);
    await move(
      "segmento",
      (await getPrisma().segmento.findUniqueOrThrow({ where: { nome: "Reforma" } })).id,
      "up",
    );
    expect((await getPrisma().segmento.findMany({ orderBy: { ordem: "asc" } }))[0]!.nome).toBe(
      "Reforma",
    );
  });
});

describe("perguntas personalizadas", () => {
  let subId: number;
  beforeEach(async () => {
    await resetDatabase();
    await seedSegmentos(getPrisma());
    subId = (await getPrisma().subsegmento.findFirstOrThrow({ where: { nome: "Pintura" } })).id;
  });

  it("cria, edita, ordena e desativa perguntas", async () => {
    const p1 = await createPergunta(subId, {
      texto: "Tamanho da parede (m²)?",
      tipo: "numero",
      obrigatoria: true,
    });
    const p2 = await createPergunta(subId, {
      texto: "Qual cor?",
      tipo: "opcoes",
      opcoes: ["Branco", "Cinza", "Branco"],
    });
    if (!p1.ok || !p2.ok) throw new Error("setup");
    expect(
      (await getPrisma().pergunta.findUniqueOrThrow({ where: { id: p2.data.id } })).opcoes,
    ).toEqual(["Branco", "Cinza"]);

    await move("pergunta", p2.data.id, "up");
    expect((await listActivePerguntas(subId)).map((p) => p.id)).toEqual([p2.data.id, p1.data.id]);

    await updatePergunta(p1.data.id, { texto: "Área em m²?", tipo: "numero", obrigatoria: false });
    await setPerguntaAtiva(p2.data.id, false);
    const active = await listActivePerguntas(subId);
    expect(active).toEqual([
      { id: p1.data.id, texto: "Área em m²?", tipo: "numero", obrigatoria: false, opcoes: [] },
    ]);
    expect(await getPrisma().pergunta.count()).toBe(2);
  });

  it("valida o texto e as opções", async () => {
    expect((await createPergunta(subId, { texto: "", tipo: "texto_curto" })).ok).toBe(false);
    expect(
      await createPergunta(subId, { texto: "Qual cor?", tipo: "opcoes", opcoes: ["Só uma"] }),
    ).toEqual({
      ok: false,
      error: "Informe pelo menos duas opções (uma por linha).",
    });
    expect(
      (await createPergunta(subId, { texto: "Qual?", tipo: "inventado" as "numero" })).ok,
    ).toBe(false);
    // Opções são ignoradas quando o tipo não é "opcoes".
    const p = await createPergunta(subId, {
      texto: "Algo?",
      tipo: "texto_curto",
      opcoes: ["a", "b"],
    });
    if (!p.ok) throw new Error("setup");
    expect(
      (await getPrisma().pergunta.findUniqueOrThrow({ where: { id: p.data.id } })).opcoes,
    ).toEqual([]);
  });
});
