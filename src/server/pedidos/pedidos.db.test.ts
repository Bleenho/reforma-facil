import sharp from "sharp";
import { beforeEach, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db/prisma";
import { createPergunta } from "@/server/catalog/catalog";
import { MemoryStorage, setStorageForTests } from "@/server/storage/storage";
import { resetDatabase } from "@/test/db";
import { createCliente, sampleJpeg, setupMarketplace } from "@/test/fixtures";
import { addFotoPedido, createPedido, criarPedidoTx, MAX_FOTOS, validarPedido } from "./pedidos";
import { addFotoRascunho, createRascunho } from "./rascunhos";

describe("pedido de orçamento", () => {
  let m: Awaited<ReturnType<typeof setupMarketplace>>;
  let cliente: string;
  let storage: MemoryStorage;

  beforeEach(async () => {
    await resetDatabase();
    m = await setupMarketplace();
    cliente = await createCliente();
    storage = new MemoryStorage();
    setStorageForTests(storage);
  });

  const valid = () => ({
    subsegmentoId: m.pintura.id,
    cidadeId: m.sp.id,
    bairro: "Moema",
    descricao: "Pintar a sala e dois quartos, paredes brancas.",
    prazo: "uma_semana" as const,
  });

  it("salva um pedido válido com as respostas", async () => {
    const area = await createPergunta(m.pintura.id, {
      texto: "Área (m²)?",
      tipo: "numero",
      obrigatoria: true,
    });
    const cor = await createPergunta(m.pintura.id, {
      texto: "Cor?",
      tipo: "opcoes",
      opcoes: ["Branco", "Cinza"],
    });
    if (!area.ok || !cor.ok) throw new Error("setup");
    const result = await createPedido(cliente, {
      ...valid(),
      respostas: { [area.data.id]: "45,5", [cor.data.id]: "Cinza" },
    });
    if (!result.ok) throw new Error(result.error);
    const pedido = await getPrisma().pedidoOrcamento.findUniqueOrThrow({
      where: { id: result.data.id },
      include: { respostas: true },
    });
    expect(pedido).toMatchObject({
      clienteId: cliente,
      status: "aberto",
      prestadorId: null,
      bairro: "Moema",
    });
    expect(pedido.respostas.map((r) => r.valor).sort()).toEqual(["45.5", "Cinza"]);
  });

  it("recusa campos inválidos", async () => {
    expect((await createPedido(cliente, { ...valid(), bairro: "" })).ok).toBe(false);
    expect((await createPedido(cliente, { ...valid(), descricao: "curta" })).ok).toBe(false);
    expect((await createPedido(cliente, { ...valid(), prazo: "ontem" as "urgente" })).ok).toBe(
      false,
    );
    expect((await createPedido(cliente, { ...valid(), cidadeId: 99999 })).ok).toBe(false);
    expect((await createPedido(cliente, { ...valid(), descricao: "x".repeat(2001) })).ok).toBe(
      false,
    );
  });

  it("recusa subsegmento inativo, pergunta de outro subsegmento e obrigatória sem resposta", async () => {
    await getPrisma().subsegmento.update({ where: { id: m.eletrica.id }, data: { ativo: false } });
    expect(await createPedido(cliente, { ...valid(), subsegmentoId: m.eletrica.id })).toEqual({
      ok: false,
      error: "Esse serviço não está disponível.",
    });
    const deOutro = await createPergunta(m.eletrica.id, {
      texto: "Voltagem?",
      tipo: "texto_curto",
    });
    const obrigatoria = await createPergunta(m.pintura.id, {
      texto: "Área?",
      tipo: "numero",
      obrigatoria: true,
    });
    if (!deOutro.ok || !obrigatoria.ok) throw new Error("setup");
    expect(
      await createPedido(cliente, {
        ...valid(),
        respostas: { [deOutro.data.id]: "220", [obrigatoria.data.id]: "10" },
      }),
    ).toEqual({ ok: false, error: "Há respostas para perguntas que não são deste serviço." });
    expect(await createPedido(cliente, valid())).toEqual({ ok: false, error: "Responda: Área?" });
    expect(
      await createPedido(cliente, { ...valid(), respostas: { [obrigatoria.data.id]: "dez" } }),
    ).toEqual({
      ok: false,
      error: "Informe um número: Área?",
    });
    expect(await getPrisma().pedidoOrcamento.count()).toBe(0);
  });

  it("limita pedidos por cliente por hora", async () => {
    for (let i = 0; i < 10; i++) expect((await createPedido(cliente, valid())).ok).toBe(true);
    expect(await createPedido(cliente, valid())).toMatchObject({
      ok: false,
      error: expect.stringMatching(/muitos pedidos/),
    });
  });

  it("foto: reduzida, sem metadados, guardada só pela chave", async () => {
    const created = await createPedido(cliente, valid());
    if (!created.ok) throw new Error("setup");
    const result = await addFotoPedido(cliente, created.data.id, await sampleJpeg());
    if (!result.ok) throw new Error(result.error);
    const foto = await getPrisma().pedidoFoto.findUniqueOrThrow({ where: { id: result.data.id } });
    expect(foto.chave).toMatch(new RegExp(`^pedidos/${created.data.id}/[0-9a-f-]+\\.jpg$`));
    expect(foto.chave).not.toMatch(/^https?:/);
    const stored = storage.objects.get(foto.chave)!;
    const meta = await sharp(stored.body).metadata();
    expect(meta.format).toBe("jpeg");
    expect(Math.max(meta.width!, meta.height!)).toBe(1600);
    expect(meta.exif).toBeUndefined();
  });

  it("foto: recusa arquivo que não é imagem, pedido de outro cliente e passar do limite", async () => {
    const created = await createPedido(cliente, valid());
    if (!created.ok) throw new Error("setup");
    const id = created.data.id;
    expect((await addFotoPedido(cliente, id, Buffer.from("%PDF-1.4 não é foto"))).ok).toBe(false);
    const outro = await createCliente("outro@exemplo.com");
    expect(await addFotoPedido(outro, id, await sampleJpeg(100, 100))).toEqual({
      ok: false,
      error: "Pedido não encontrado.",
    });
    const small = await sampleJpeg(200, 200);
    const results = await Promise.all(
      Array.from({ length: MAX_FOTOS + 2 }, () => addFotoPedido(cliente, id, small)),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(MAX_FOTOS);
    expect(await getPrisma().pedidoFoto.count({ where: { pedidoId: id } })).toBe(MAX_FOTOS);
    expect(storage.objects.size).toBe(MAX_FOTOS);
  });

  it("anexa as fotos do rascunho ao pedido e apaga o rascunho", async () => {
    const rascunho = await createRascunho();
    for (let i = 0; i < 2; i++) {
      const r = await addFotoRascunho(rascunho.id, await sampleJpeg(200, 200));
      if (!r.ok) throw new Error(r.error);
    }
    const chaves = (await getPrisma().rascunhoFoto.findMany()).map((f) => f.chave).sort();
    const result = await createPedido(cliente, valid(), { rascunhoId: rascunho.id });
    if (!result.ok) throw new Error(result.error);
    const fotos = await getPrisma().pedidoFoto.findMany({ where: { pedidoId: result.data.id } });
    expect(fotos.map((f) => f.chave).sort()).toEqual(chaves);
    expect(fotos.every((f) => f.etapa === "pedido")).toBe(true);
    expect(await getPrisma().rascunhoPedido.count()).toBe(0);
    expect(await getPrisma().rascunhoFoto.count()).toBe(0);
  });

  it("criarPedidoTx desfaz tudo se a transação falhar depois", async () => {
    const rascunho = await createRascunho();
    await addFotoRascunho(rascunho.id, await sampleJpeg(200, 200));
    const dados = await validarPedido(valid());
    if (!dados.ok) throw new Error(dados.error);
    await expect(
      getPrisma().$transaction(async (tx) => {
        await criarPedidoTx(tx, cliente, dados.data, rascunho.id);
        throw new Error("falha forçada");
      }),
    ).rejects.toThrow("falha forçada");
    expect(await getPrisma().pedidoOrcamento.count()).toBe(0);
    expect(await getPrisma().pedidoFoto.count()).toBe(0);
    expect(await getPrisma().rascunhoFoto.count()).toBe(1);
  });
});
