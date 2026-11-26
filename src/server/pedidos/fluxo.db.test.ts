import { beforeEach, describe, expect, it } from "vitest";
import { FakeEmailSender, setEmailSenderForTests, type EmailSender } from "@/lib/email";
import { getPrisma } from "@/lib/db/prisma";
import { countUnread, listAvisos, markRead, retryFailedEmails } from "@/server/avisos/avisos";
import type { SessionUser } from "@/server/auth/session";
import { createPasswordUser, resetDatabase } from "@/test/db";
import { createCliente, setupMarketplace } from "@/test/fixtures";
import { detalheParaPrestador, filaDoPrestador, meusPedidosDoPrestador } from "./consultas";
import {
  cancelarPedido,
  enviarMensagem,
  listHistorico,
  listMensagens,
  PEDIDO_JA_PEGO,
  pegarPedido,
  soltarPedido,
} from "./fluxo";
import { createPedido } from "./pedidos";

const asUser = async (id: string): Promise<SessionUser> => {
  const u = await getPrisma().user.findUniqueOrThrow({ where: { id } });
  return { id: u.id, name: u.name, email: u.email, role: u.role, mustChangePassword: false };
};

describe("fila, pegar, soltar, cancelar, chat e avisos", () => {
  let m: Awaited<ReturnType<typeof setupMarketplace>>;
  let cliente: SessionUser;
  let pintor: SessionUser;
  let pintor2: SessionUser;
  let eletricista: SessionUser;
  let dono: SessionUser;
  let mail: FakeEmailSender;

  const novoPedido = async (
    overrides: Partial<{ subsegmentoId: number; cidadeId: number; bairro: string }> = {},
  ) => {
    const r = await createPedido(cliente.id, {
      subsegmentoId: m.pintura.id,
      cidadeId: m.sp.id,
      bairro: "Moema",
      descricao: "Pintar a sala inteira, por favor.",
      prazo: "urgente",
      ...overrides,
    });
    if (!r.ok) throw new Error(r.error);
    return r.data.id;
  };

  beforeEach(async () => {
    await resetDatabase();
    mail = new FakeEmailSender();
    setEmailSenderForTests(mail);
    m = await setupMarketplace();
    cliente = await asUser(await createCliente());
    pintor = await asUser(m.prestadorUserId);
    const p2 = await createPasswordUser({
      email: "pintor2@exemplo.com",
      password: "senha-certa-123",
      role: "prestador",
      name: "Pintor Dois",
    });
    await getPrisma().prestador.create({
      data: {
        userId: p2,
        telefone: "5511911112222",
        documento: "52998224725",
        subsegmentos: { create: [{ subsegmentoId: m.pintura.id }] },
        cidades: { create: [{ cidadeId: m.sp.id }] },
      },
    });
    pintor2 = await asUser(p2);
    const el = await createPasswordUser({
      email: "eletricista@exemplo.com",
      password: "senha-certa-123",
      role: "prestador",
    });
    await getPrisma().prestador.create({
      data: {
        userId: el,
        telefone: "5511933334444",
        documento: "52998224725",
        subsegmentos: { create: [{ subsegmentoId: m.eletrica.id }] },
        cidades: { create: [{ cidadeId: m.sp.id }] },
      },
    });
    eletricista = await asUser(el);
    dono = await asUser(
      await createPasswordUser({ email: "dono@exemplo.com", password: "senha-certa-123" }),
    );
  });

  it("pedido novo: histórico com autor e aviso só para os prestadores do subsegmento e da cidade", async () => {
    const id = await novoPedido();
    const hist = await listHistorico(cliente, id);
    expect(hist).toHaveLength(1);
    expect(hist![0]).toMatchObject({ de: null, para: "aberto", autor: { name: "Ana Cliente" } });
    expect(await countUnread(pintor.id)).toBe(1);
    expect(await countUnread(pintor2.id)).toBe(1);
    expect(await countUnread(eletricista.id)).toBe(0);
    expect(mail.sent.map((e) => e.to).sort()).toEqual([
      "pintor2@exemplo.com",
      "pintor@exemplo.com",
    ]);
    // Pedido em Campinas: ninguém de SP é avisado.
    await novoPedido({ cidadeId: m.campinas.id });
    expect(await countUnread(pintor.id)).toBe(1);
  });

  it("fila: só abertos do subsegmento e cidade, mais novo primeiro, sem contato do cliente", async () => {
    const a = await novoPedido({ bairro: "Aclimação" });
    await novoPedido({ subsegmentoId: m.eletrica.id });
    await novoPedido({ cidadeId: m.campinas.id });
    const b = await novoPedido({ bairro: "Brooklin" });
    const fila = await filaDoPrestador(pintor);
    expect(fila!.items.map((p) => p.id)).toEqual([b, a]);
    expect(JSON.stringify(fila)).not.toMatch(/Ana Cliente|cliente@exemplo|5511912345678/);
    expect((await filaDoPrestador(eletricista))!.items).toHaveLength(1);
    expect(await filaDoPrestador(cliente)).toBeNull();

    // Prestador sem cidade não vê nada.
    await getPrisma().prestadorCidade.deleteMany({ where: { prestador: { userId: pintor.id } } });
    expect((await filaDoPrestador(pintor))!.items).toEqual([]);
  });

  it("detalhe: sem contato antes de pegar; com contato depois", async () => {
    const id = await novoPedido();
    const before = await detalheParaPrestador(pintor, id);
    expect(before).toMatchObject({ isMine: false, contato: null });
    expect(JSON.stringify(before)).not.toMatch(/Ana Cliente|cliente@exemplo|5511912345678/);
    expect(await detalheParaPrestador(eletricista, id)).toBeNull();

    expect(await pegarPedido(pintor, id)).toEqual({ ok: true, data: undefined });
    const after = await detalheParaPrestador(pintor, id);
    expect(after!.contato).toEqual({
      nome: "Ana Cliente",
      telefone: "5511912345678",
      email: "cliente@exemplo.com",
    });
    expect(await detalheParaPrestador(pintor2, id)).toBeNull();
  });

  it("pegar ao mesmo tempo: um vence, o outro recebe 'já foi pego'", async () => {
    const id = await novoPedido();
    const results = await Promise.all([pegarPedido(pintor, id), pegarPedido(pintor2, id)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toEqual({ ok: false, error: PEDIDO_JA_PEGO });
    const pedido = await getPrisma().pedidoOrcamento.findUniqueOrThrow({ where: { id } });
    expect(pedido.status).toBe("pego");
    expect(pedido.pegoEm).not.toBeNull();
    // Sai da fila dos outros e aparece em "Meus pedidos" de quem pegou.
    const winner = results[0]!.ok ? pintor : pintor2;
    const loser = winner === pintor ? pintor2 : pintor;
    expect((await filaDoPrestador(loser))!.items).toEqual([]);
    expect((await meusPedidosDoPrestador(winner))!.map((p) => p.id)).toEqual([id]);
    expect(await meusPedidosDoPrestador(loser)).toEqual([]);
    expect(await countUnread(cliente.id)).toBe(1);
  });

  it("só prestador do subsegmento pega; dono e cliente não pegam", async () => {
    const id = await novoPedido();
    expect((await pegarPedido(eletricista, id)).ok).toBe(false);
    expect((await pegarPedido(dono, id)).ok).toBe(false);
    expect((await pegarPedido(cliente, id)).ok).toBe(false);
  });

  it("soltar: só quem pegou; volta para a fila e o cliente é avisado", async () => {
    const id = await novoPedido();
    await pegarPedido(pintor, id);
    expect((await soltarPedido(pintor2, id)).ok).toBe(false);
    expect(await soltarPedido(pintor, id)).toEqual({ ok: true, data: undefined });
    const pedido = await getPrisma().pedidoOrcamento.findUniqueOrThrow({ where: { id } });
    expect(pedido).toMatchObject({ status: "aberto", prestadorId: null, pegoEm: null });
    expect((await filaDoPrestador(pintor2))!.items.map((p) => p.id)).toEqual([id]);
    const avisos = await listAvisos(cliente.id);
    expect(avisos[0]!.tipo).toBe("pedido_solto");
    expect((await listHistorico(cliente, id))!.map((h) => h.para)).toEqual([
      "aberto",
      "pego",
      "aberto",
    ]);
  });

  it("cancelar: só o cliente dono; sai da fila; prestador avisado; não cancela depois de concluído", async () => {
    const id = await novoPedido();
    await pegarPedido(pintor, id);
    const outro = await asUser(await createCliente("outro@exemplo.com", "Outro"));
    expect((await cancelarPedido(outro, id)).ok).toBe(false);
    expect((await cancelarPedido(pintor, id)).ok).toBe(false);
    expect(await cancelarPedido(cliente, id, "Mudei de ideia")).toEqual({
      ok: true,
      data: undefined,
    });
    expect((await listAvisos(pintor.id)).some((a) => a.tipo === "pedido_cancelado")).toBe(true);
    expect((await pegarPedido(pintor2, id)).ok).toBe(false);
    expect((await enviarMensagem(cliente, id, "oi")).ok).toBe(false);
    expect((await cancelarPedido(cliente, id)).ok).toBe(false);

    const id2 = await novoPedido();
    await getPrisma().pedidoOrcamento.update({ where: { id: id2 }, data: { status: "concluido" } });
    expect((await cancelarPedido(cliente, id2)).ok).toBe(false);
  });

  it("chat: só depois de pegar; participantes e donos; terceiros não leem", async () => {
    const id = await novoPedido();
    expect((await enviarMensagem(cliente, id, "Olá?")).ok).toBe(false);
    await pegarPedido(pintor, id);
    expect((await enviarMensagem(pintor, id, "Oi! Posso ir amanhã?")).ok).toBe(true);
    expect((await enviarMensagem(cliente, id, "<script>alert(1)</script> Pode sim")).ok).toBe(true);
    expect((await enviarMensagem(cliente, id, "")).ok).toBe(false);
    expect((await enviarMensagem(cliente, id, "x".repeat(1001))).ok).toBe(false);
    expect((await enviarMensagem(pintor2, id, "intruso")).ok).toBe(false);

    const msgs = await listMensagens(dono, id);
    expect(msgs!.map((m) => m.texto)).toEqual([
      "Oi! Posso ir amanhã?",
      "<script>alert(1)</script> Pode sim",
    ]);
    expect(await listMensagens(pintor2, id)).toBeNull();
    expect(
      await listMensagens(await asUser(await createCliente("x@exemplo.com", "X")), id),
    ).toBeNull();

    // Quem envia não é avisado; o outro lado sim (e-mail no máximo 1 a cada 15 min).
    const avisosCliente = (await listAvisos(cliente.id)).filter((a) => a.tipo === "mensagem");
    const avisosPintor = (await listAvisos(pintor.id)).filter((a) => a.tipo === "mensagem");
    expect(avisosCliente).toHaveLength(1);
    expect(avisosPintor).toHaveLength(1);
  });

  it("avisos: cada um vê e marca só os seus; falha de e-mail fica registrada e pode reenviar", async () => {
    const failing: EmailSender = { send: async () => Promise.reject(new Error("Resend fora")) };
    setEmailSenderForTests(failing);
    const id = await novoPedido();
    const avisos = await getPrisma().aviso.findMany({ where: { pedidoId: id } });
    expect(avisos.every((a) => a.emailErro === "Resend fora" && a.emailEnviadoEm === null)).toBe(
      true,
    );
    expect((await getPrisma().pedidoOrcamento.findUniqueOrThrow({ where: { id } })).status).toBe(
      "aberto",
    );

    await markRead(pintor2.id, avisos.find((a) => a.destinatarioId === pintor.id)!.id);
    expect(await countUnread(pintor.id)).toBe(1);
    await markRead(pintor.id);
    expect(await countUnread(pintor.id)).toBe(0);

    setEmailSenderForTests(mail);
    expect(await retryFailedEmails()).toBe(2);
    expect(mail.sent).toHaveLength(2);
  });

  it("histórico visível para cliente, prestador do pedido e donos; não para terceiros", async () => {
    const id = await novoPedido();
    await pegarPedido(pintor, id);
    expect(await listHistorico(cliente, id)).toHaveLength(2);
    expect(await listHistorico(pintor, id)).toHaveLength(2);
    expect(await listHistorico(dono, id)).toHaveLength(2);
    expect(await listHistorico(pintor2, id)).toBeNull();
    expect(
      await listHistorico(await asUser(await createCliente("z@exemplo.com", "Z")), id),
    ).toBeNull();
  });
  it("revisão: prestador não vê o nome do cliente no histórico antes de pegar, nem de outro prestador", async () => {
    const id = await novoPedido();
    const antes = JSON.stringify(await listHistorico(pintor, id));
    expect(antes).not.toContain("Ana Cliente");
    expect(antes).toContain("Cliente");
    await pegarPedido(pintor2, id);
    await soltarPedido(pintor2, id);
    const depois = JSON.stringify(await listHistorico(pintor, id));
    expect(depois).not.toContain("Pintor Dois");
    expect(depois).not.toContain("Ana Cliente");
    await pegarPedido(pintor, id);
    const meu = JSON.stringify(await listHistorico(pintor, id));
    expect(meu).toContain("Ana Cliente");
    expect(meu).not.toContain("Pintor Dois");
  });

  it("revisão: quem soltou não pega de novo; novo prestador não lê a conversa anterior", async () => {
    const id = await novoPedido();
    await pegarPedido(pintor, id);
    await enviarMensagem(pintor, id, "Meu preço é 500, meu zap é 11 99999-0000");
    await enviarMensagem(cliente, id, "Combinado com você");
    await soltarPedido(pintor, id);
    expect(await pegarPedido(pintor, id)).toEqual({
      ok: false,
      error: "Você já soltou este pedido antes e não pode pegá-lo de novo.",
    });
    expect((await pegarPedido(pintor2, id)).ok).toBe(true);
    expect(await listMensagens(pintor2, id)).toEqual([]);
    expect((await listMensagens(cliente, id))!.length).toBe(2);
    expect((await listMensagens(dono, id))!.length).toBe(2);
  });

  it("revisão: contato some depois do cancelamento; avisos de mensagem não duplicam em paralelo", async () => {
    const id = await novoPedido();
    await pegarPedido(pintor, id);
    await Promise.all(Array.from({ length: 5 }, (_, i) => enviarMensagem(pintor, id, `msg ${i}`)));
    expect((await listAvisos(cliente.id)).filter((a) => a.tipo === "mensagem")).toHaveLength(1);
    await cancelarPedido(cliente, id);
    expect((await detalheParaPrestador(pintor, id))!.contato).toBeNull();
  });

  it("revisão: bairro não aceita link", async () => {
    expect(
      await createPedido(cliente.id, {
        subsegmentoId: m.pintura.id,
        cidadeId: m.sp.id,
        bairro: "Acesse www.golpe.com",
        descricao: "Pintar a sala inteira, por favor.",
        prazo: "urgente",
      }),
    ).toEqual({ ok: false, error: "Informe só o nome do bairro." });
  });
});
