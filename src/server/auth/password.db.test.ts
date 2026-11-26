import { beforeEach, describe, expect, it } from "vitest";
import { FakeEmailSender, setEmailSenderForTests } from "@/lib/email";
import { getPrisma } from "@/lib/db/prisma";
import { hashToken } from "@/lib/tokens";
import { createClientUser, createPasswordUser, ipHeaders, resetDatabase } from "@/test/db";
import { changePassword } from "./change-password";
import { loginWithPassword } from "./login";
import {
  createPasswordResetToken,
  findValidResetToken,
  INVALID_LINK_ERROR,
  requestPasswordReset,
  RESET_REQUESTED_MESSAGE,
  resetPassword,
} from "./password-reset";

const INITIAL = "senha-inicial-123";
const NEW = "nova-senha-forte-456";

describe("troca de senha obrigatória", () => {
  beforeEach(resetDatabase);

  it("troca a senha, limpa a flag e só a nova funciona", async () => {
    const id = await createPasswordUser({
      email: "dono@exemplo.com",
      password: INITIAL,
      mustChangePassword: true,
    });
    const result = await changePassword(id, {
      currentPassword: INITIAL,
      newPassword: NEW,
      confirmPassword: NEW,
    });
    expect(result).toEqual({ ok: true });

    const user = await getPrisma().user.findUniqueOrThrow({
      where: { id },
      include: { accounts: true },
    });
    expect(user.mustChangePassword).toBe(false);
    expect(user.accounts[0]!.password).not.toContain(NEW);
    expect(
      (await loginWithPassword({ email: "dono@exemplo.com", password: NEW }, ipHeaders())).ok,
    ).toBe(true);
    expect(
      (await loginWithPassword({ email: "dono@exemplo.com", password: INITIAL }, ipHeaders())).ok,
    ).toBe(false);
  });

  it("recusa senha atual errada, senha fraca, igual à atual e confirmação diferente", async () => {
    const id = await createPasswordUser({
      email: "dono@exemplo.com",
      password: INITIAL,
      mustChangePassword: true,
    });
    expect(
      await changePassword(id, {
        currentPassword: "errada-1234",
        newPassword: NEW,
        confirmPassword: NEW,
      }),
    ).toEqual({
      ok: false,
      error: "A senha atual está incorreta.",
    });
    expect(
      (
        await changePassword(id, {
          currentPassword: INITIAL,
          newPassword: "curta",
          confirmPassword: "curta",
        })
      ).ok,
    ).toBe(false);
    expect(
      await changePassword(id, {
        currentPassword: INITIAL,
        newPassword: INITIAL,
        confirmPassword: INITIAL,
      }),
    ).toEqual({
      ok: false,
      error: "A nova senha precisa ser diferente da atual.",
    });
    expect(
      (
        await changePassword(id, {
          currentPassword: INITIAL,
          newPassword: NEW,
          confirmPassword: NEW + "x",
        })
      ).ok,
    ).toBe(false);
    const user = await getPrisma().user.findUniqueOrThrow({ where: { id } });
    expect(user.mustChangePassword).toBe(true);
  });
});

describe("esqueci a senha", () => {
  let mail: FakeEmailSender;
  beforeEach(async () => {
    await resetDatabase();
    mail = new FakeEmailSender();
    setEmailSenderForTests(mail);
  });

  it("envia o link só para quem tem senha, com a mesma resposta para todos", async () => {
    await createPasswordUser({ email: "dono@exemplo.com", password: INITIAL });
    await createClientUser("cliente@exemplo.com");

    const a = await requestPasswordReset("dono@exemplo.com", "1.1.1.1");
    const b = await requestPasswordReset("ninguem@exemplo.com", "1.1.1.1");
    const c = await requestPasswordReset("cliente@exemplo.com", "1.1.1.1");
    expect(a).toEqual({ message: RESET_REQUESTED_MESSAGE });
    expect(b).toEqual(a);
    expect(c).toEqual(a);

    expect(mail.sent).toHaveLength(1);
    expect(mail.sent[0]!.to).toBe("dono@exemplo.com");
    const token = new URL(mail.sent[0]!.text.match(/https?:\/\/\S+/)![0]).searchParams.get(
      "token",
    )!;
    expect(token.length).toBeGreaterThan(30);
    const stored = await getPrisma().passwordResetToken.findFirstOrThrow();
    expect(stored.tokenHash).toBe(hashToken(token));
    expect(stored.tokenHash).not.toBe(token);
  });

  it("limita pedidos por e-mail e por IP", async () => {
    await createPasswordUser({ email: "dono@exemplo.com", password: INITIAL });
    for (let i = 0; i < 5; i++) await requestPasswordReset("dono@exemplo.com", "2.2.2.2");
    expect(mail.sent).toHaveLength(3);

    mail.clear();
    for (let i = 0; i < 12; i++) await requestPasswordReset(`x${i}@exemplo.com`, "3.3.3.3");
    await createPasswordUser({ email: "outro@exemplo.com", password: INITIAL });
    await requestPasswordReset("outro@exemplo.com", "3.3.3.3");
    expect(mail.sent).toHaveLength(0);
  });

  it("token válido, vencido, usado e inexistente", async () => {
    const id = await createPasswordUser({ email: "dono@exemplo.com", password: INITIAL });
    const t0 = new Date("2026-11-26T10:00:00Z");
    const token = await createPasswordResetToken(id, t0);
    expect(await findValidResetToken(token, new Date("2026-11-26T10:59:00Z"))).not.toBeNull();
    expect(await findValidResetToken(token, new Date("2026-11-26T11:00:01Z"))).toBeNull();
    expect(await findValidResetToken("nao-existe", t0)).toBeNull();

    const newer = await createPasswordResetToken(id, t0);
    expect(await findValidResetToken(token, t0)).toBeNull(); // pedido novo invalida o anterior
    expect(await findValidResetToken(newer, t0)).not.toBeNull();
  });

  it("redefine a senha, derruba as sessões e o link não funciona de novo", async () => {
    const id = await createPasswordUser({ email: "dono@exemplo.com", password: INITIAL });
    await loginWithPassword({ email: "dono@exemplo.com", password: INITIAL }, ipHeaders());
    expect(await getPrisma().session.count({ where: { userId: id } })).toBe(1);

    const token = await createPasswordResetToken(id);
    expect(await resetPassword(token, { newPassword: NEW, confirmPassword: NEW })).toEqual({
      ok: true,
    });
    expect(await getPrisma().session.count({ where: { userId: id } })).toBe(0);
    expect(
      (await loginWithPassword({ email: "dono@exemplo.com", password: NEW }, ipHeaders())).ok,
    ).toBe(true);
    expect(
      (await loginWithPassword({ email: "dono@exemplo.com", password: INITIAL }, ipHeaders())).ok,
    ).toBe(false);

    expect(
      await resetPassword(token, {
        newPassword: "outra-senha-789",
        confirmPassword: "outra-senha-789",
      }),
    ).toEqual({
      ok: false,
      error: INVALID_LINK_ERROR,
    });
  });

  it("duas redefinições ao mesmo tempo: só uma vale", async () => {
    const id = await createPasswordUser({ email: "dono@exemplo.com", password: INITIAL });
    const token = await createPasswordResetToken(id);
    const results = await Promise.all([
      resetPassword(token, {
        newPassword: "primeira-senha-1",
        confirmPassword: "primeira-senha-1",
      }),
      resetPassword(token, {
        newPassword: "segunda-senha-22",
        confirmPassword: "segunda-senha-22",
      }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
  });

  it("aplica a política de senha", async () => {
    const id = await createPasswordUser({ email: "dono@exemplo.com", password: INITIAL });
    const token = await createPasswordResetToken(id);
    expect(
      (await resetPassword(token, { newPassword: "curta", confirmPassword: "curta" })).ok,
    ).toBe(false);
    expect(await findValidResetToken(token)).not.toBeNull();
  });
});
