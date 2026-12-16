import { beforeEach, describe, expect, it } from "vitest";
import { FakeEmailSender, setEmailSenderForTests } from "@/lib/email";
import { getPrisma } from "@/lib/db/prisma";
import { hashToken } from "@/lib/tokens";
import { createClientUser, createPasswordUser, resetDatabase } from "@/test/db";
import {
  confirmEmail,
  createEmailConfirmationToken,
  findValidConfirmationToken,
  INVALID_CONFIRMATION_ERROR,
  precisaConfirmarEmail,
  requestEmailConfirmationResend,
  sendEmailConfirmation,
} from "./email-confirmation";

async function clienteNaoConfirmado(email = "c@exemplo.com") {
  const id = await createPasswordUser({ email, password: "senha-certa-123", role: "cliente" });
  await getPrisma().user.update({ where: { id }, data: { emailVerified: false } });
  return id;
}

describe("confirmação de e-mail do cliente", () => {
  let mail: FakeEmailSender;
  beforeEach(async () => {
    await resetDatabase();
    mail = new FakeEmailSender();
    setEmailSenderForTests(mail);
  });

  it("o aviso só aparece para cliente não confirmado", async () => {
    const naoConfirmado = await clienteNaoConfirmado();
    const link = await createClientUser("link@exemplo.com"); // Google ou link mágico: já confirmado
    const dono = await createPasswordUser({ email: "d@exemplo.com", password: "senha-certa-123" });
    expect(await precisaConfirmarEmail(naoConfirmado)).toBe(true);
    expect(await precisaConfirmarEmail(link)).toBe(false);
    expect(await precisaConfirmarEmail(dono)).toBe(false);
  });

  it("envia o e-mail com token de 24 horas, só o hash fica no banco", async () => {
    const id = await clienteNaoConfirmado();
    const t0 = new Date("2026-12-12T10:00:00Z");
    await sendEmailConfirmation(id, t0);
    expect(mail.sent).toHaveLength(1);
    const token = new URL(mail.sent[0]!.text.match(/https?:\/\/\S+/)![0]).searchParams.get(
      "token",
    )!;
    const stored = await getPrisma().confirmacaoEmail.findFirstOrThrow();
    expect(stored.tokenHash).toBe(hashToken(token));
    expect(stored.tokenHash).not.toBe(token);
    expect(stored.expiresAt.toISOString()).toBe("2026-12-13T10:00:00.000Z");
  });

  it("não envia para quem já confirmou ou não é cliente", async () => {
    await sendEmailConfirmation(await createClientUser("ok@exemplo.com"));
    await sendEmailConfirmation(
      await createPasswordUser({ email: "d@exemplo.com", password: "senha-certa-123" }),
    );
    expect(mail.sent).toHaveLength(0);
  });

  it("confirma uma vez só: o segundo uso falha e emailVerified fica verdadeiro", async () => {
    const id = await clienteNaoConfirmado();
    const token = await createEmailConfirmationToken(id);
    expect(await confirmEmail(token)).toEqual({ ok: true });
    expect((await getPrisma().user.findUniqueOrThrow({ where: { id } })).emailVerified).toBe(true);
    expect(await precisaConfirmarEmail(id)).toBe(false);
    expect(await confirmEmail(token)).toEqual({ ok: false, error: INVALID_CONFIRMATION_ERROR });
  });

  it("duas confirmações ao mesmo tempo: só uma vale", async () => {
    const id = await clienteNaoConfirmado();
    const token = await createEmailConfirmationToken(id);
    const results = await Promise.all([confirmEmail(token), confirmEmail(token)]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
  });

  it("token vencido, inexistente ou invalidado por um novo falha", async () => {
    const id = await clienteNaoConfirmado();
    const t0 = new Date("2026-12-12T10:00:00Z");
    const velho = await createEmailConfirmationToken(id, t0);
    expect(
      await findValidConfirmationToken(velho, new Date("2026-12-13T09:59:00Z")),
    ).not.toBeNull();
    expect((await confirmEmail(velho, new Date("2026-12-13T10:00:01Z"))).ok).toBe(false);
    expect((await confirmEmail("nao-existe")).ok).toBe(false);
    const novo = await createEmailConfirmationToken(id, t0);
    expect((await confirmEmail(velho, t0)).ok).toBe(false);
    expect((await confirmEmail(novo, t0)).ok).toBe(true);
  });

  it("não confirma usuário desativado", async () => {
    const id = await clienteNaoConfirmado();
    const token = await createEmailConfirmationToken(id);
    await getPrisma().user.update({ where: { id }, data: { active: false } });
    expect((await confirmEmail(token)).ok).toBe(false);
  });

  it("o reenvio para no limite de 3 por usuário a cada 15 minutos", async () => {
    const id = await clienteNaoConfirmado();
    const t0 = new Date("2026-12-12T10:00:00Z");
    const results = [];
    for (let i = 0; i < 4; i++)
      results.push(await requestEmailConfirmationResend(id, "1.1.1.1", { now: t0 }));
    expect(results.map((r) => r.ok)).toEqual([true, true, true, false]);
    expect(mail.sent).toHaveLength(3);
    const later = await requestEmailConfirmationResend(id, "1.1.1.1", {
      now: new Date("2026-12-12T10:20:00Z"),
    });
    expect(later.ok).toBe(true);
  });

  it("o reenvio também tem limite por IP", async () => {
    let bloqueado = 0;
    for (let i = 0; i < 12; i++) {
      const id = await clienteNaoConfirmado(`c${i}@exemplo.com`);
      const r = await requestEmailConfirmationResend(id, "9.9.9.9");
      if (!r.ok) bloqueado++;
    }
    expect(bloqueado).toBe(2);
  });

  it("reenvio para cliente já confirmado não manda e-mail", async () => {
    const id = await createClientUser("ok@exemplo.com");
    const r = await requestEmailConfirmationResend(id, "1.1.1.1");
    expect(r.ok).toBe(true);
    expect(mail.sent).toHaveLength(0);
  });
});
