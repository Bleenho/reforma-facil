import { beforeEach, describe, expect, it } from "vitest";
import { FakeEmailSender, setEmailSenderForTests } from "@/lib/email";
import { getPrisma } from "@/lib/db/prisma";
import { hashToken } from "@/lib/tokens";
import { createClientUser, createPasswordUser, ipHeaders, resetDatabase } from "@/test/db";
import { changePassword, clienteTemSenha, criarSenhaCliente } from "./change-password";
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

  it("envia o link para donos, prestadores e clientes, com a mesma resposta para todos", async () => {
    await createPasswordUser({ email: "dono@exemplo.com", password: INITIAL });
    await createClientUser("cliente@exemplo.com");

    const a = await requestPasswordReset("dono@exemplo.com", "1.1.1.1");
    const b = await requestPasswordReset("ninguem@exemplo.com", "1.1.1.1");
    const c = await requestPasswordReset("cliente@exemplo.com", "1.1.1.1");
    expect(a).toEqual({ message: RESET_REQUESTED_MESSAGE });
    expect(b).toEqual(a);
    expect(c).toEqual(a);

    expect(mail.sent).toHaveLength(2);
    expect(mail.sent[0]!.to).toBe("dono@exemplo.com");
    expect(mail.sent[1]!.to).toBe("cliente@exemplo.com");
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
      role: "dono",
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

describe("senha do cliente", () => {
  beforeEach(resetDatabase);
  const SENHA = "senha-do-cliente-1";

  it("esqueci a senha envia o link também para cliente ativo", async () => {
    const fake = new FakeEmailSender();
    setEmailSenderForTests(fake);
    await createClientUser("c@exemplo.com");
    await requestPasswordReset("c@exemplo.com", "1.1.1.1");
    expect(fake.sent).toHaveLength(1);
    expect(fake.sent[0]!.to).toBe("c@exemplo.com");
  });

  it("cliente com senha redefine e entra com a nova", async () => {
    const id = await createPasswordUser({
      email: "c@exemplo.com",
      password: INITIAL,
      role: "cliente",
    });
    const token = await createPasswordResetToken(id);
    expect(await resetPassword(token, { newPassword: NEW, confirmPassword: NEW })).toEqual({
      ok: true,
      role: "cliente",
    });
    expect(await loginWithPassword({ email: "c@exemplo.com", password: NEW }, ipHeaders())).toEqual(
      { ok: true, redirectTo: "/cliente" },
    );
  });

  it("cliente sem senha cria a senha pelo link, confirma o e-mail e depois entra", async () => {
    const id = await createClientUser("c@exemplo.com");
    await getPrisma().user.update({ where: { id }, data: { emailVerified: false } });
    const token = await createPasswordResetToken(id);
    expect((await resetPassword(token, { newPassword: NEW, confirmPassword: NEW })).ok).toBe(true);
    expect((await getPrisma().user.findUniqueOrThrow({ where: { id } })).emailVerified).toBe(true);
    expect(await clienteTemSenha(id)).toBe(true);
    expect(
      (await loginWithPassword({ email: "c@exemplo.com", password: NEW }, ipHeaders())).ok,
    ).toBe(true);
    // link usado não vale de novo
    expect(await resetPassword(token, { newPassword: NEW, confirmPassword: NEW })).toEqual({
      ok: false,
      error: INVALID_LINK_ERROR,
    });
  });

  it("link vencido é recusado para cliente sem senha", async () => {
    const id = await createClientUser("c@exemplo.com");
    const token = await createPasswordResetToken(id, new Date("2026-11-26T10:00:00Z"));
    const result = await resetPassword(
      token,
      { newPassword: NEW, confirmPassword: NEW },
      new Date("2026-11-26T12:00:00Z"),
    );
    expect(result).toEqual({ ok: false, error: INVALID_LINK_ERROR });
    expect(await clienteTemSenha(id)).toBe(false);
  });

  it("cliente com senha troca a senha e entra com a nova", async () => {
    const id = await createPasswordUser({
      email: "c@exemplo.com",
      password: INITIAL,
      role: "cliente",
    });
    expect(
      (
        await changePassword(id, {
          currentPassword: INITIAL,
          newPassword: NEW,
          confirmPassword: NEW,
        })
      ).ok,
    ).toBe(true);
    expect(
      (await loginWithPassword({ email: "c@exemplo.com", password: NEW }, ipHeaders())).ok,
    ).toBe(true);
  });

  it("criarSenhaCliente: cliente logado cria a senha e entra com ela", async () => {
    const id = await createClientUser("c@exemplo.com");
    expect(await criarSenhaCliente(id, { newPassword: SENHA, confirmPassword: SENHA })).toEqual({
      ok: true,
    });
    expect(
      await loginWithPassword({ email: "c@exemplo.com", password: SENHA }, ipHeaders()),
    ).toEqual({ ok: true, redirectTo: "/cliente" });
  });

  it("criarSenhaCliente recusa senha curta, confirmação diferente, senha já criada e papel errado", async () => {
    const id = await createClientUser("c@exemplo.com");
    expect(
      (await criarSenhaCliente(id, { newPassword: "curta", confirmPassword: "curta" })).ok,
    ).toBe(false);
    expect(
      (await criarSenhaCliente(id, { newPassword: SENHA, confirmPassword: "outra-coisa-123" })).ok,
    ).toBe(false);
    expect((await criarSenhaCliente(id, { newPassword: SENHA, confirmPassword: SENHA })).ok).toBe(
      true,
    );
    expect((await criarSenhaCliente(id, { newPassword: NEW, confirmPassword: NEW })).ok).toBe(
      false,
    );
    const dono = await createPasswordUser({ email: "d@exemplo.com", password: INITIAL });
    expect((await criarSenhaCliente(dono, { newPassword: NEW, confirmPassword: NEW })).ok).toBe(
      false,
    );
    expect(
      await criarSenhaCliente("nao-existe", { newPassword: NEW, confirmPassword: NEW }),
    ).toEqual({ ok: false, error: "Só clientes criam senha por aqui." });
  });

  it("criarSenhaCliente recusa e-mail não confirmado (usar Esqueci a senha)", async () => {
    const id = await createClientUser("c@exemplo.com");
    await getPrisma().user.update({ where: { id }, data: { emailVerified: false } });
    expect((await criarSenhaCliente(id, { newPassword: SENHA, confirmPassword: SENHA })).ok).toBe(
      false,
    );
    expect(await clienteTemSenha(id)).toBe(false);
  });
});
