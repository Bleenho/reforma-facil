import { beforeEach, describe, expect, it, vi } from "vitest";

const sendMock = vi.fn();
vi.mock("resend", () => ({
  Resend: vi.fn(function () {
    return { emails: { send: sendMock } };
  }),
}));

import { FakeEmailSender, getEmailSender, setEmailSenderForTests } from "./index";
import { ResendEmailSender } from "./resend";

describe("FakeEmailSender", () => {
  it("guarda as mensagens enviadas", async () => {
    const fake = new FakeEmailSender();
    await fake.send({ to: "a@exemplo.com", subject: "Oi", text: "Olá" });
    expect(fake.sent).toEqual([{ to: "a@exemplo.com", subject: "Oi", text: "Olá" }]);
    fake.clear();
    expect(fake.sent).toHaveLength(0);
  });
});

describe("ResendEmailSender", () => {
  beforeEach(() => sendMock.mockReset());

  it("envia pelo Resend com o remetente configurado", async () => {
    sendMock.mockResolvedValue({ data: { id: "abc" }, error: null });
    const sender = new ResendEmailSender("chave-de-teste", "App <app@exemplo.com>");
    const result = await sender.send({ to: "b@exemplo.com", subject: "Assunto", text: "Corpo" });
    expect(result).toEqual({ id: "abc" });
    expect(sendMock).toHaveBeenCalledWith({
      from: "App <app@exemplo.com>",
      to: "b@exemplo.com",
      subject: "Assunto",
      text: "Corpo",
    });
  });

  it("falha sem expor o conteúdo da mensagem", async () => {
    sendMock.mockResolvedValue({ data: null, error: { name: "validation_error", message: "x" } });
    const sender = new ResendEmailSender("chave-de-teste", "app@exemplo.com");
    const promise = sender.send({ to: "c@exemplo.com", subject: "s", text: "token-secreto" });
    await expect(promise).rejects.toThrow(/validation_error/);
    await expect(promise).rejects.not.toThrow(/token-secreto/);
  });
});

describe("getEmailSender", () => {
  beforeEach(() => setEmailSenderForTests(undefined));

  it("usa o fake nos testes", () => {
    expect(getEmailSender()).toBeInstanceOf(FakeEmailSender);
  });

  it("permite trocar o envio nos testes", () => {
    const fake = new FakeEmailSender();
    setEmailSenderForTests(fake);
    expect(getEmailSender()).toBe(fake);
  });
});
