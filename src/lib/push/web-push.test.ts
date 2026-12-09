import { createECDH, randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const sendNotification = vi.fn();
vi.mock("web-push", async (importOriginal) => {
  const real = await importOriginal<typeof import("web-push")>();
  return { ...real, sendNotification: (...args: unknown[]) => sendNotification(...args) };
});

import { generateRequestDetails, WebPushError } from "web-push";
import { WebPushSender } from "./web-push";

function chaves() {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  return { pub: ecdh.getPublicKey().toString("base64url"), priv: ecdh.getPrivateKey() };
}

function aparelho() {
  return {
    endpoint: "https://fcm.googleapis.com/fcm/send/aparelho-1",
    p256dh: chaves().pub,
    auth: randomBytes(16).toString("base64url"),
  };
}

function vapid() {
  const k = chaves();
  return {
    subject: "mailto:teste@exemplo.com",
    publicKey: k.pub,
    privateKey: k.priv.toString("base64url"),
  };
}

const payload = { title: "Pedido novo", body: "Pintura em Moema", url: "/prestador/fila" };
const erro = (status: number) => new WebPushError("falhou", status, {}, "", "endpoint");

describe("WebPushSender", () => {
  beforeEach(() => sendNotification.mockReset());

  it("manda o conteúdo em JSON, assinado com VAPID, validade de 1 dia e urgência alta", async () => {
    sendNotification.mockResolvedValue({ statusCode: 201 });
    const v = vapid();
    const destino = aparelho();
    expect(await new WebPushSender(v).send(destino, payload)).toEqual({ status: "ok" });
    const [sub, body, options] = sendNotification.mock.calls[0]!;
    expect(sub).toEqual({
      endpoint: destino.endpoint,
      keys: { p256dh: destino.p256dh, auth: destino.auth },
    });
    expect(JSON.parse(body)).toEqual(payload);
    expect(options).toMatchObject({ vapidDetails: v, TTL: 86400, urgency: "high" });
  });

  it("404 e 410 viram 'expirada' (o aparelho cancelou)", async () => {
    const sender = new WebPushSender(vapid());
    sendNotification.mockRejectedValueOnce(erro(410));
    expect(await sender.send(aparelho(), payload)).toEqual({ status: "expirada" });
    sendNotification.mockRejectedValueOnce(erro(404));
    expect(await sender.send(aparelho(), payload)).toEqual({ status: "expirada" });
  });

  it("outros erros viram falha passageira, sem lançar exceção", async () => {
    sendNotification.mockRejectedValueOnce(erro(500));
    expect(await new WebPushSender(vapid()).send(aparelho(), payload)).toMatchObject({
      status: "erro",
      erro: expect.stringContaining("500"),
    });
    sendNotification.mockRejectedValueOnce(new Error("rede caiu"));
    expect((await new WebPushSender(vapid()).send(aparelho(), payload)).status).toBe("erro");
  });

  it("com chaves no formato do navegador, a requisição real sai cifrada e assinada", () => {
    const v = vapid();
    const destino = aparelho();
    const req = generateRequestDetails(
      { endpoint: destino.endpoint, keys: { p256dh: destino.p256dh, auth: destino.auth } },
      JSON.stringify(payload),
      { vapidDetails: v, TTL: 86400, urgency: "high" },
    );
    expect(req.headers["Content-Encoding"]).toBe("aes128gcm");
    expect(String(req.headers.Authorization)).toMatch(/^vapid t=.+, k=/);
    expect(Buffer.from(req.body as Buffer).toString("latin1")).not.toContain("Moema");
  });

  it("nunca faz POST fora dos serviços de push (a inscrição é descartada)", async () => {
    const destino = { ...aparelho(), endpoint: "https://10.0.0.5/push" };
    expect(await new WebPushSender(vapid()).send(destino, payload)).toEqual({
      status: "expirada",
    });
    expect(sendNotification).not.toHaveBeenCalled();
  });
});
