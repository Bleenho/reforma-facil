import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => import("@/test/next-mocks").then((m) => m.headersMock));
vi.mock("@/server/auth/auth", () => import("@/test/next-mocks").then((m) => m.authMock));

import { getPrisma } from "@/lib/db/prisma";
import { FakeEmailSender, setEmailSenderForTests } from "@/lib/email";
import { parseDateOnly } from "@/lib/dates";
import { listAvisos } from "@/server/avisos/avisos";
import type { SessionUser } from "@/server/auth/session";
import { pegarPedido } from "@/server/pedidos/fluxo";
import { createPedido } from "@/server/pedidos/pedidos";
import { MemoryStorage, setStorageForTests } from "@/server/storage/storage";
import { createPasswordUser, resetDatabase } from "@/test/db";
import { createCliente, sampleJpeg, setupMarketplace } from "@/test/fixtures";
import { setSessionUser } from "@/test/session-state";
import { GET as getFoto } from "@/app/api/fotos/[id]/route";
import { POST as postFoto } from "@/app/api/pedidos/[id]/fotos/route";
import {
  addFotoEtapa,
  aprovarEtapa,
  enviarEtapa,
  listEtapas,
  MAX_FOTOS_ETAPA,
  pedirAjusteEtapa,
  reenviarEtapa,
} from "./etapas";
import { aceitarOrcamento, enviarOrcamento } from "./orcamentos";
import { planoEntradaERestante } from "./plano";

const NOW = new Date("2026-12-12T15:00:00Z");
const d = (s: string) => parseDateOnly(s)!;

const asUser = async (id: string): Promise<SessionUser> => {
  const u = await getPrisma().user.findUniqueOrThrow({ where: { id } });
  return { id: u.id, name: u.name, email: u.email, role: u.role, mustChangePassword: false };
};

describe("etapas da obra", () => {
  let m: Awaited<ReturnType<typeof setupMarketplace>>;
  let cliente: SessionUser;
  let outroCliente: SessionUser;
  let pintor: SessionUser;
  let pintor2: SessionUser;
  let dono: SessionUser;
  let pedidoId: number;
  let negocioId: number;
  let parcelaMeioId: number;
  let storage: MemoryStorage;

  async function fechar(exige: boolean) {
    await getPrisma().segmento.update({
      where: { id: m.pintura.segmentoId },
      data: { exigeAprovacaoEtapa: exige },
    });
    const sent = await enviarOrcamento(
      pintor,
      pedidoId,
      {
        valorCentavos: 200000,
        datas: [d("2026-12-20")],
        plano: planoEntradaERestante(200000, 50000),
      },
      NOW,
    );
    if (!sent.ok) throw new Error(sent.error);
    const done = await aceitarOrcamento(cliente, sent.data.id, d("2026-12-20"), NOW);
    if (!done.ok) throw new Error(done.error);
    negocioId = (await getPrisma().negocio.findUniqueOrThrow({ where: { pedidoId } })).id;
    // Parcela de conclusão (prevista): é a que a etapa libera.
    parcelaMeioId = (
      await getPrisma().negocioParcela.findFirstOrThrow({ where: { negocioId, tipo: "conclusao" } })
    ).id;
  }

  beforeEach(async () => {
    await resetDatabase();
    setEmailSenderForTests(new FakeEmailSender());
    storage = new MemoryStorage();
    setStorageForTests(storage);
    m = await setupMarketplace();
    cliente = await asUser(await createCliente());
    outroCliente = await asUser(await createCliente("outro@exemplo.com", "Outro"));
    pintor = await asUser(m.prestadorUserId);
    dono = await asUser(
      await createPasswordUser({ email: "dono@exemplo.com", password: "senha-certa-123" }),
    );
    const p2 = await createPasswordUser({
      email: "p2@exemplo.com",
      password: "senha-certa-123",
      role: "prestador",
    });
    await getPrisma().prestador.create({
      data: { userId: p2, telefone: "5511911112222", documento: "52998224725" },
    });
    pintor2 = await asUser(p2);
    const r = await createPedido(cliente.id, {
      subsegmentoId: m.pintura.id,
      cidadeId: m.sp.id,
      bairro: "Moema",
      descricao: "Pintar a sala inteira, por favor.",
      prazo: "urgente",
    });
    if (!r.ok) throw new Error(r.error);
    pedidoId = r.data.id;
    expect((await pegarPedido(pintor, pedidoId)).ok).toBe(true);
  });

  it("só o prestador do pedido envia etapa, e só com parcela do próprio negócio", async () => {
    await fechar(false);
    for (const quem of [cliente, outroCliente, pintor2, dono]) {
      expect((await enviarEtapa(quem, negocioId, { descricao: "Primeira demão" })).ok).toBe(false);
    }
    expect((await enviarEtapa(pintor, negocioId, { descricao: "  " })).ok).toBe(false);
    expect(
      (await enviarEtapa(pintor, negocioId, { descricao: "Primeira demão", parcelaId: 999999 })).ok,
    ).toBe(false);
    const ok = await enviarEtapa(pintor, negocioId, {
      descricao: "Primeira demão",
      parcelaId: parcelaMeioId,
    });
    expect(ok.ok).toBe(true);
    const avisos = await listAvisos(cliente.id);
    expect(avisos.some((a) => a.tipo === "etapa_enviada")).toBe(true);
    expect((await listAvisos(outroCliente.id)).some((a) => a.tipo === "etapa_enviada")).toBe(false);
    expect(
      await getPrisma().pedidoHistorico.count({
        where: { observacao: { startsWith: "Etapa enviada" } },
      }),
    ).toBe(1);
  });

  it("fotos da etapa: imagem, até 6, só o prestador do pedido, privadas", async () => {
    await fechar(false);
    const etapa = await enviarEtapa(pintor, negocioId, { descricao: "Primeira demão" });
    if (!etapa.ok) throw new Error(etapa.error);
    const id = etapa.data.id;
    const jpeg = await sampleJpeg(200, 200);
    expect((await addFotoEtapa(cliente, pedidoId, id, jpeg)).ok).toBe(false);
    expect((await addFotoEtapa(pintor2, pedidoId, id, jpeg)).ok).toBe(false);
    expect((await addFotoEtapa(pintor, pedidoId + 99, id, jpeg)).ok).toBe(false);
    expect((await addFotoEtapa(pintor, pedidoId, id, Buffer.from("%PDF-1.4 nao e foto"))).ok).toBe(
      false,
    );
    const results = await Promise.all(
      Array.from({ length: MAX_FOTOS_ETAPA + 2 }, () => addFotoEtapa(pintor, pedidoId, id, jpeg)),
    );
    expect(results.filter((r) => r.ok)).toHaveLength(MAX_FOTOS_ETAPA);
    const fotos = await getPrisma().pedidoFoto.findMany({ where: { etapaObraId: id } });
    expect(fotos).toHaveLength(MAX_FOTOS_ETAPA);
    expect(fotos.every((f) => f.etapa === "etapa" && !f.chave.startsWith("http"))).toBe(true);
    expect(storage.objects.size).toBe(MAX_FOTOS_ETAPA);
    // Depois de aprovada, não entra foto nova.
    await aprovarEtapa(cliente, id, NOW);
    expect((await addFotoEtapa(pintor, pedidoId, id, jpeg)).ok).toBe(false);
  });

  it("aprovar libera a parcela quando o segmento exige; sem exigência só registra a aprovação", async () => {
    await fechar(true);
    const etapa = await enviarEtapa(pintor, negocioId, {
      descricao: "Pintura pronta",
      parcelaId: parcelaMeioId,
    });
    if (!etapa.ok) throw new Error(etapa.error);
    for (const quem of [pintor, pintor2, outroCliente, dono]) {
      expect((await aprovarEtapa(quem, etapa.data.id, NOW)).ok).toBe(false);
    }
    expect((await aprovarEtapa(cliente, etapa.data.id, NOW)).ok).toBe(true);
    expect((await aprovarEtapa(cliente, etapa.data.id, NOW)).ok).toBe(false); // já decidida
    const parcela = await getPrisma().negocioParcela.findUniqueOrThrow({
      where: { id: parcelaMeioId },
    });
    expect(parcela.status).toBe("liberada");
    const avisos = (await listAvisos(pintor.id)).map((a) => a.tipo);
    expect(avisos).toEqual(expect.arrayContaining(["etapa_aprovada", "parcela_liberada"]));
  });

  it("sem exigência dos donos, aprovar não mexe na parcela", async () => {
    await fechar(false);
    const etapa = await enviarEtapa(pintor, negocioId, {
      descricao: "Pintura pronta",
      parcelaId: parcelaMeioId,
    });
    if (!etapa.ok) throw new Error(etapa.error);
    expect((await aprovarEtapa(cliente, etapa.data.id, NOW)).ok).toBe(true);
    expect(
      (await getPrisma().negocioParcela.findUniqueOrThrow({ where: { id: parcelaMeioId } })).status,
    ).toBe("prevista");
  });

  it("pedir ajuste exige motivo, devolve a etapa ao prestador e dá para reenviar", async () => {
    await fechar(true);
    const etapa = await enviarEtapa(pintor, negocioId, {
      descricao: "Pintura pronta",
      parcelaId: parcelaMeioId,
    });
    if (!etapa.ok) throw new Error(etapa.error);
    const id = etapa.data.id;
    expect((await pedirAjusteEtapa(cliente, id, "  ", NOW)).ok).toBe(false);
    expect((await pedirAjusteEtapa(pintor, id, "Falta retoque no canto", NOW)).ok).toBe(false);
    expect((await pedirAjusteEtapa(outroCliente, id, "Falta retoque no canto", NOW)).ok).toBe(
      false,
    );
    expect((await pedirAjusteEtapa(cliente, id, "Falta retoque no canto", NOW)).ok).toBe(true);
    const aposAjuste = await getPrisma().etapaObra.findUniqueOrThrow({ where: { id } });
    expect(aposAjuste).toMatchObject({
      situacao: "ajuste_pedido",
      motivo: "Falta retoque no canto",
    });
    // A parcela não foi liberada e o cliente não aprova uma etapa que está com o prestador.
    expect(
      (await getPrisma().negocioParcela.findUniqueOrThrow({ where: { id: parcelaMeioId } })).status,
    ).toBe("prevista");
    expect((await aprovarEtapa(cliente, id, NOW)).ok).toBe(false);
    expect((await listAvisos(pintor.id)).some((a) => a.tipo === "etapa_ajuste")).toBe(true);

    expect((await reenviarEtapa(cliente, id)).ok).toBe(false);
    expect((await reenviarEtapa(pintor, id)).ok).toBe(true);
    expect((await reenviarEtapa(pintor, id)).ok).toBe(false);
    expect((await aprovarEtapa(cliente, id, NOW)).ok).toBe(true);
    const hist = await getPrisma().pedidoHistorico.findMany({
      where: { pedidoId, observacao: { not: null } },
    });
    const textos = hist.map((h) => h.observacao ?? "");
    expect(textos.some((t) => t.startsWith("Etapa enviada"))).toBe(true);
    expect(textos.some((t) => t.startsWith("Ajuste pedido"))).toBe(true);
    expect(textos.some((t) => t.startsWith("Etapa aprovada"))).toBe(true);
  });

  it("cada perfil lista só as etapas do seu pedido", async () => {
    await fechar(false);
    await enviarEtapa(pintor, negocioId, { descricao: "Primeira demão" });
    expect(await listEtapas(cliente, pedidoId)).toHaveLength(1);
    expect(await listEtapas(pintor, pedidoId)).toHaveLength(1);
    expect(await listEtapas(dono, pedidoId)).toHaveLength(1);
    expect(await listEtapas(outroCliente, pedidoId)).toBeNull();
    expect(await listEtapas(pintor2, pedidoId)).toBeNull();
  });

  describe("rotas de foto da etapa (papel e vínculo com o pedido)", () => {
    let etapaId: number;
    let fotoId: number;

    beforeEach(async () => {
      await fechar(false);
      const etapa = await enviarEtapa(pintor, negocioId, { descricao: "Primeira demão" });
      if (!etapa.ok) throw new Error(etapa.error);
      etapaId = etapa.data.id;
      const foto = await addFotoEtapa(pintor, pedidoId, etapaId, await sampleJpeg(300, 300));
      if (!foto.ok) throw new Error(foto.error);
      fotoId = foto.data.id;
    });

    const ver = () =>
      getFoto(new Request(`http://localhost/api/fotos/${fotoId}`), {
        params: Promise.resolve({ id: String(fotoId) }),
      });

    it.each([
      ["sem sessão", null, 401],
      ["cliente do pedido", "cliente", 200],
      ["prestador do pedido", "pintor", 200],
      ["dono", "dono", 200],
      ["outro cliente", "outroCliente", 404],
      ["outro prestador", "pintor2", 404],
    ])("ver a foto: %s", async (_n, who, status) => {
      const ids: Record<string, string> = {
        cliente: cliente.id,
        pintor: pintor.id,
        dono: dono.id,
        outroCliente: outroCliente.id,
        pintor2: pintor2.id,
      };
      setSessionUser(who ? ids[who]! : null);
      const res = await ver();
      expect(res.status).toBe(status);
      if (status === 200) expect(res.headers.get("cache-control")).toContain("no-store");
    });

    const enviar = async (
      arquivo: Uint8Array | string,
      query = `?etapa=obra&etapaId=${etapaId}`,
    ) => {
      const form = new FormData();
      form.set(
        "foto",
        new File([typeof arquivo === "string" ? arquivo : new Uint8Array(arquivo)], "a.jpg"),
      );
      const encoded = new Response(form);
      const bytes = new Uint8Array(await encoded.arrayBuffer());
      return postFoto(
        new Request(`http://localhost/api/pedidos/${pedidoId}/fotos${query}`, {
          method: "POST",
          body: bytes,
          headers: {
            "content-type": encoded.headers.get("content-type")!,
            "content-length": String(bytes.byteLength),
          },
        }),
        { params: Promise.resolve({ id: String(pedidoId) }) },
      );
    };

    it("enviar foto da etapa: só o prestador do pedido; arquivo inválido é recusado", async () => {
      const jpeg = await sampleJpeg(100, 100);
      setSessionUser(null);
      expect((await enviar(jpeg)).status).toBe(401);
      setSessionUser(cliente.id);
      expect((await enviar(jpeg)).status).toBe(403);
      setSessionUser(dono.id);
      expect((await enviar(jpeg)).status).toBe(403);
      setSessionUser(pintor2.id);
      expect((await enviar(jpeg)).status).toBe(404);
      setSessionUser(pintor.id);
      expect((await enviar("isto não é uma foto")).status).toBe(400);
      expect((await enviar(jpeg, "?etapa=obra")).status).toBe(404);
      expect((await enviar(jpeg)).status).toBe(201);
      expect(await getPrisma().pedidoFoto.count({ where: { etapaObraId: etapaId } })).toBe(2);
    });
  });
});
