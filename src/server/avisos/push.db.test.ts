import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db/prisma";
import { FakeEmailSender, setEmailSenderForTests } from "@/lib/email";
import { FakePushSender, setPushSenderForTests } from "@/lib/push";
import { createPedido } from "@/server/pedidos/pedidos";
import { createPasswordUser, resetDatabase } from "@/test/db";
import { createCliente, setupMarketplace } from "@/test/fixtures";
import { notify } from "./avisos";
import { sendPushToUser } from "./push";

describe("notificações no celular (push)", () => {
  let push: FakePushSender;
  let prestadorId: string;
  let outroId: string;
  let pedidoId: number;

  const inscrever = (userId: string, endpoint: string) =>
    getPrisma().pushInscricao.create({
      data: { userId, endpoint, p256dh: "chave-p256dh", auth: "chave-auth" },
    });

  beforeEach(async () => {
    await resetDatabase();
    setEmailSenderForTests(new FakeEmailSender());
    push = new FakePushSender();
    setPushSenderForTests(push);
    const m = await setupMarketplace();
    prestadorId = m.prestadorUserId;
    outroId = await createPasswordUser({
      email: "outro@exemplo.com",
      password: "senha-certa-123",
      role: "prestador",
    });
    const clienteId = await createCliente();
    const r = await createPedido(clienteId, {
      subsegmentoId: m.pintura.id,
      cidadeId: m.sp.id,
      bairro: "Moema",
      descricao: "Pintar a sala inteira, por favor.",
      prazo: "urgente",
    });
    if (!r.ok) throw new Error(r.error);
    pedidoId = r.data.id;
    push.clear(); // o pedido novo já notificou o pintor; os testes começam do zero
  });

  afterEach(() => setPushSenderForTests(undefined));

  it("todo aviso vai para todos os aparelhos do destinatário, e de mais ninguém", async () => {
    await inscrever(prestadorId, "https://push.exemplo.com/celular");
    await inscrever(prestadorId, "https://push.exemplo.com/computador");
    await inscrever(outroId, "https://push.exemplo.com/outro");

    await notify([
      {
        destinatarioId: prestadorId,
        tipo: "mensagem",
        pedidoId,
        texto: "Nova mensagem no pedido #1",
        link: `/prestador/pedidos/${pedidoId}`,
      },
    ]);

    expect(push.sent.map((s) => s.destino.endpoint).sort()).toEqual([
      "https://push.exemplo.com/celular",
      "https://push.exemplo.com/computador",
    ]);
    expect(push.sent[0]!.payload).toEqual({
      title: "Nova mensagem",
      body: "Nova mensagem no pedido #1",
      url: `/prestador/pedidos/${pedidoId}`,
      tag: `pedido-${pedidoId}`,
    });
    const aviso = await getPrisma().aviso.findFirstOrThrow({
      where: { destinatarioId: prestadorId, tipo: "mensagem" },
    });
    expect(aviso.pushEnviadoEm).not.toBeNull();
  });

  it("o pedido novo chega como notificação para o prestador da região", async () => {
    await inscrever(prestadorId, "https://push.exemplo.com/celular");
    const clienteId = await getPrisma().pedidoOrcamento.findUniqueOrThrow({
      where: { id: pedidoId },
      select: { clienteId: true, subsegmentoId: true, cidadeId: true },
    });
    const r = await createPedido(clienteId.clienteId, {
      subsegmentoId: clienteId.subsegmentoId,
      cidadeId: clienteId.cidadeId,
      bairro: "Pinheiros",
      descricao: "Pintar o quarto, por favor.",
      prazo: "urgente",
    });
    expect(r.ok).toBe(true);
    expect(push.sent).toHaveLength(1);
    expect(push.sent[0]!.payload.title).toBe("Pedido novo");
  });

  it("email: false desliga só o e-mail; a notificação no celular sai", async () => {
    await inscrever(prestadorId, "https://push.exemplo.com/celular");
    await notify([
      {
        destinatarioId: prestadorId,
        tipo: "pedido_novo",
        pedidoId,
        texto: "Pedido disponível de novo",
        link: "/prestador/fila",
        email: false,
      },
    ]);
    expect(push.sent).toHaveLength(1);
  });

  it("respeita o limite de 10 minutos dos avisos da negociação", async () => {
    await inscrever(prestadorId, "https://push.exemplo.com/celular");
    const visita = (n: number) => ({
      destinatarioId: prestadorId,
      tipo: "visita" as const,
      pedidoId,
      texto: `Visita ${n}`,
      link: `/prestador/pedidos/${pedidoId}`,
    });
    await notify([visita(1)]);
    await notify([visita(2)]);
    expect(push.sent.map((s) => s.payload.body)).toEqual(["Visita 1"]);
    expect(await getPrisma().aviso.count({ where: { tipo: "visita" } })).toBe(2);
  });

  it("apaga a inscrição que o navegador diz ter vencido e segue com as outras", async () => {
    await inscrever(prestadorId, "https://push.exemplo.com/vencida");
    await inscrever(prestadorId, "https://push.exemplo.com/boa");
    push.expiradas.add("https://push.exemplo.com/vencida");

    const entregues = await sendPushToUser(prestadorId, {
      title: "t",
      body: "b",
      url: "/prestador",
    });

    expect(entregues).toBe(1);
    const restantes = await getPrisma().pushInscricao.findMany({
      select: { endpoint: true, usadaEm: true },
    });
    expect(restantes).toHaveLength(1);
    expect(restantes[0]!.endpoint).toBe("https://push.exemplo.com/boa");
    expect(restantes[0]!.usadaEm).not.toBeNull();
  });

  it("falha passageira não apaga a inscrição nem derruba o aviso", async () => {
    await inscrever(prestadorId, "https://push.exemplo.com/instavel");
    push.falhando.add("https://push.exemplo.com/instavel");
    const ids = await notify([
      {
        destinatarioId: prestadorId,
        tipo: "nova_avaliacao",
        texto: "Nova avaliação",
        link: "/prestador/avaliacoes",
      },
    ]);
    expect(ids).toHaveLength(1);
    expect(await getPrisma().pushInscricao.count()).toBe(1);
    const aviso = await getPrisma().aviso.findUniqueOrThrow({ where: { id: ids[0]! } });
    expect(aviso.pushEnviadoEm).toBeNull();
  });

  it("usuário desativado não recebe", async () => {
    await inscrever(prestadorId, "https://push.exemplo.com/celular");
    await getPrisma().user.update({ where: { id: prestadorId }, data: { active: false } });
    await notify([
      {
        destinatarioId: prestadorId,
        tipo: "nova_avaliacao",
        texto: "Nova avaliação",
        link: "/prestador/avaliacoes",
      },
    ]);
    expect(push.sent).toHaveLength(0);
  });

  it("sem chaves VAPID (notificações desligadas) o aviso é criado e nada quebra", async () => {
    setPushSenderForTests(null);
    await inscrever(prestadorId, "https://push.exemplo.com/celular");
    const ids = await notify([
      {
        destinatarioId: prestadorId,
        tipo: "nova_avaliacao",
        texto: "Nova avaliação",
        link: "/prestador/avaliacoes",
      },
    ]);
    expect(ids).toHaveLength(1);
    expect(await sendPushToUser(prestadorId, { title: "t", body: "b", url: "/" })).toBe(0);
  });
});
