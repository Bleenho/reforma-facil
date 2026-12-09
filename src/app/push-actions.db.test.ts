import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => import("@/test/next-mocks").then((m) => m.headersMock));
vi.mock("next/cache", () => import("@/test/next-mocks").then((m) => m.cacheMock));
vi.mock("@/server/auth/auth", () => import("@/test/next-mocks").then((m) => m.authMock));

import { getPrisma } from "@/lib/db/prisma";
import { FakePushSender, setPushSenderForTests } from "@/lib/push";
import { MAX_APARELHOS } from "@/server/push/inscricoes";
import { createClientUser, createPasswordUser, resetDatabase } from "@/test/db";
import { redirectOf, setSessionUser } from "@/test/session-state";
import { logoutAction } from "./sair/actions";
import { cancelarPushAction, inscreverPushAction, testarPushAction } from "./push-actions";

const aparelho = (n: number | string = 1) => ({
  endpoint: `https://fcm.googleapis.com/fcm/send/aparelho-${n}`,
  keys: {
    p256dh:
      "BNcRdreALRFXTkOOUHK1EtK2wtaz5Ry4YfYCA_0QTpQtUbVlUls0VJXg7A8u-Ts1XbjhazAkj7I99e8QcYP7DkM",
    auth: "tBHItJI5svbpez7KI4CCXg",
  },
  aparelho: "Android · Chrome",
});

describe("ações de notificação do aparelho", () => {
  let push: FakePushSender;
  let ids: { dono: string; prestador: string; cliente: string };

  beforeEach(async () => {
    await resetDatabase();
    push = new FakePushSender();
    setPushSenderForTests(push);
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

  afterEach(() => setPushSenderForTests(undefined));

  it("sem sessão vai ao login e nada é gravado", async () => {
    setSessionUser(null);
    expect(await redirectOf(() => inscreverPushAction(aparelho()))).toBe("/entrar");
    expect(await redirectOf(() => cancelarPushAction({ endpoint: aparelho().endpoint }))).toBe(
      "/entrar",
    );
    expect(await redirectOf(() => testarPushAction())).toBe("/entrar");
    expect(await getPrisma().pushInscricao.count()).toBe(0);
  });

  it("prestador, cliente e dono podem ativar no próprio aparelho", async () => {
    for (const [i, who] of (["prestador", "cliente", "dono"] as const).entries()) {
      setSessionUser(ids[who]);
      expect(await inscreverPushAction(aparelho(i))).toEqual({ ok: true, data: undefined });
    }
    const rows = await getPrisma().pushInscricao.findMany({ orderBy: { id: "asc" } });
    expect(rows.map((r) => r.userId)).toEqual([ids.prestador, ids.cliente, ids.dono]);
    expect(rows[0]!.aparelho).toBe("Android · Chrome");
  });

  it("o dono da inscrição vem da sessão, não do que o navegador manda", async () => {
    setSessionUser(ids.prestador);
    await inscreverPushAction({ ...aparelho(), userId: ids.dono });
    const row = await getPrisma().pushInscricao.findFirstOrThrow();
    expect(row.userId).toBe(ids.prestador);
  });

  it("mesmo aparelho com outra pessoa logada passa a notificar essa pessoa", async () => {
    setSessionUser(ids.prestador);
    await inscreverPushAction(aparelho());
    setSessionUser(ids.cliente);
    await inscreverPushAction(aparelho());
    const rows = await getPrisma().pushInscricao.findMany();
    expect(rows).toHaveLength(1);
    expect(rows[0]!.userId).toBe(ids.cliente);
  });

  it("recusa endereço que não é https ou grande demais", async () => {
    setSessionUser(ids.prestador);
    const http = { ...aparelho(), endpoint: "http://push.exemplo.com/x" };
    const longo = { ...aparelho(), endpoint: `https://push.exemplo.com/${"a".repeat(1000)}` };
    const semChave = { endpoint: aparelho().endpoint };
    for (const ruim of [http, longo, semChave, "texto", null]) {
      expect((await inscreverPushAction(ruim)).ok).toBe(false);
    }
    expect(await getPrisma().pushInscricao.count()).toBe(0);
  });

  it(`guarda no máximo ${MAX_APARELHOS} aparelhos por pessoa (o mais antigo sai)`, async () => {
    setSessionUser(ids.prestador);
    for (let i = 0; i < MAX_APARELHOS + 2; i++) {
      await getPrisma().pushInscricao.create({
        data: {
          userId: ids.prestador,
          endpoint: `https://push.exemplo.com/${i}`,
          p256dh: "p",
          auth: "a",
          createdAt: new Date(Date.UTC(2026, 0, 1, 0, i)),
        },
      });
    }
    await inscreverPushAction(aparelho("novo"));
    const endpoints = (await getPrisma().pushInscricao.findMany()).map((r) => r.endpoint);
    expect(endpoints).toHaveLength(MAX_APARELHOS);
    expect(endpoints).toContain(aparelho("novo").endpoint);
    expect(endpoints).not.toContain("https://push.exemplo.com/0");
  });

  it("desativar só apaga a inscrição de quem pede", async () => {
    setSessionUser(ids.prestador);
    await inscreverPushAction(aparelho());
    setSessionUser(ids.cliente);
    expect((await cancelarPushAction({ endpoint: aparelho().endpoint })).ok).toBe(true);
    expect(await getPrisma().pushInscricao.count()).toBe(1);
    setSessionUser(ids.prestador);
    await cancelarPushAction({ endpoint: aparelho().endpoint });
    expect(await getPrisma().pushInscricao.count()).toBe(0);
  });

  it("teste manda só para os aparelhos de quem pediu e tem limite", async () => {
    setSessionUser(ids.cliente);
    await inscreverPushAction(aparelho("cliente"));
    setSessionUser(ids.prestador);
    await inscreverPushAction(aparelho("prestador"));

    expect(await testarPushAction()).toEqual({ ok: true, data: { aparelhos: 1 } });
    expect(push.sent).toHaveLength(1);
    expect(push.sent[0]!.destino.endpoint).toBe(aparelho("prestador").endpoint);
    expect(push.sent[0]!.payload.title).toBe("Tudo certo!");

    for (let i = 0; i < 4; i++) await testarPushAction();
    const bloqueado = await testarPushAction();
    expect(bloqueado.ok).toBe(false);
    expect(push.sent).toHaveLength(5);
  });

  it("teste sem aparelho ativado avisa que nada chegou", async () => {
    setSessionUser(ids.dono);
    const r = await testarPushAction();
    expect(r.ok).toBe(false);
  });

  it("sem chaves VAPID diz que as notificações não estão disponíveis", async () => {
    setPushSenderForTests(null);
    setSessionUser(ids.prestador);
    expect(await inscreverPushAction(aparelho())).toEqual({
      ok: false,
      error: "Notificações ainda não estão disponíveis.",
    });
  });

  it("só aceita os serviços de push dos navegadores (nada de rede interna ou outro site)", async () => {
    setSessionUser(ids.prestador);
    for (const endpoint of [
      "https://172.17.0.1/push",
      "https://localhost/push",
      "https://evil.com/fcm.googleapis.com",
      "https://fcm.googleapis.com.evil.com/x",
      "https://fcm.googleapis.com:8443/fcm/send/x",
      "https://user:senha@fcm.googleapis.com/fcm/send/x",
    ]) {
      expect((await inscreverPushAction({ ...aparelho(), endpoint })).ok, endpoint).toBe(false);
    }
    for (const endpoint of [
      "https://fcm.googleapis.com/fcm/send/abc",
      "https://updates.push.services.mozilla.com/wpush/v2/abc",
      "https://wns2-par02p.notify.windows.com/w/?token=abc",
      "https://web.push.apple.com/abc",
    ]) {
      expect((await inscreverPushAction({ ...aparelho(), endpoint })).ok, endpoint).toBe(true);
    }
  });

  it("quem só sabe o endpoint de outra pessoa (sem as chaves dela) não desvia as notificações", async () => {
    setSessionUser(ids.prestador);
    await inscreverPushAction(aparelho());
    setSessionUser(ids.cliente);
    const outrasChaves = { ...aparelho(), keys: { p256dh: "AAAAAAAAAAAA", auth: "BBBBBBBBBBBB" } };
    expect((await inscreverPushAction(outrasChaves)).ok).toBe(false);
    const row = await getPrisma().pushInscricao.findFirstOrThrow();
    expect(row.userId).toBe(ids.prestador);
    expect(row.p256dh).toBe(aparelho().keys.p256dh);
  });

  it("ao sair, este aparelho para de receber as notificações de quem saiu", async () => {
    setSessionUser(ids.prestador);
    await inscreverPushAction(aparelho("meu"));
    setSessionUser(ids.cliente);
    await inscreverPushAction(aparelho("do-cliente"));

    setSessionUser(ids.prestador);
    const fd = new FormData();
    fd.set("pushEndpoint", aparelho("do-cliente").endpoint); // de outra pessoa: não apaga
    expect(await redirectOf(() => logoutAction(fd))).toBe("/entrar");
    expect(await getPrisma().pushInscricao.count()).toBe(2);

    fd.set("pushEndpoint", aparelho("meu").endpoint);
    await redirectOf(() => logoutAction(fd));
    const restantes = await getPrisma().pushInscricao.findMany();
    expect(restantes.map((r) => r.userId)).toEqual([ids.cliente]);
  });

  it("apagar o usuário apaga as inscrições dele", async () => {
    setSessionUser(ids.prestador);
    await inscreverPushAction(aparelho());
    await getPrisma().user.delete({ where: { id: ids.prestador } });
    expect(await getPrisma().pushInscricao.count()).toBe(0);
  });
});
