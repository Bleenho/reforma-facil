import { beforeEach, describe, expect, it } from "vitest";
import { FakeEmailSender, setEmailSenderForTests } from "@/lib/email";
import { getPrisma } from "@/lib/db/prisma";
import { clientIpFrom } from "@/server/request";
import { createPasswordUser, ipHeaders, resetDatabase } from "@/test/db";
import { changePassword, TOO_MANY_ATTEMPTS } from "./change-password";
import { LOGIN_ERROR, loginWithPassword } from "./login";
import { createPasswordResetToken, requestPasswordReset, resetPassword } from "./password-reset";

const PASSWORD = "senha-certa-123";

describe("proteções do login (revisão de segurança)", () => {
  beforeEach(resetDatabase);

  it("tentativas em paralelo não passam do limite de palpites", async () => {
    const id = await createPasswordUser({ email: "dono@exemplo.com", password: PASSWORD });
    const results = await Promise.all(
      Array.from({ length: 12 }, (_, i) =>
        loginWithPassword(
          { email: "dono@exemplo.com", password: `errada-${i}-xxxx` },
          ipHeaders(`1.1.1.${i}`),
        ),
      ),
    );
    expect(results.every((r) => !r.ok)).toBe(true);
    const user = await getPrisma().user.findUniqueOrThrow({ where: { id } });
    expect(user.lockedUntil).not.toBeNull();
    // Bloqueado: nem a senha certa entra agora.
    expect(
      await loginWithPassword({ email: "dono@exemplo.com", password: PASSWORD }, ipHeaders()),
    ).toEqual({
      ok: false,
      error: LOGIN_ERROR,
    });
  });

  it("IP vem do cabeçalho do proxy confiável, não do X-Forwarded-For", () => {
    expect(
      clientIpFrom(new Headers({ "x-real-ip": "200.1.1.1", "x-forwarded-for": "6.6.6.6" })),
    ).toBe("200.1.1.1");
    expect(clientIpFrom(new Headers({ "x-forwarded-for": "6.6.6.6" }))).toBe("desconhecido");
  });

  it("trocar a senha derruba as outras sessões e mantém a atual", async () => {
    const id = await createPasswordUser({ email: "dono@exemplo.com", password: PASSWORD });
    await loginWithPassword(
      { email: "dono@exemplo.com", password: PASSWORD },
      ipHeaders("1.1.1.1"),
    );
    await loginWithPassword(
      { email: "dono@exemplo.com", password: PASSWORD },
      ipHeaders("2.2.2.2"),
    );
    const [current, other] = await getPrisma().session.findMany({ where: { userId: id } });
    const result = await changePassword(
      id,
      {
        currentPassword: PASSWORD,
        newPassword: "nova-senha-forte-1",
        confirmPassword: "nova-senha-forte-1",
      },
      current!.token,
    );
    expect(result).toEqual({ ok: true });
    const left = await getPrisma().session.findMany({ where: { userId: id } });
    expect(left.map((s) => s.token)).toEqual([current!.token]);
    expect(left.map((s) => s.token)).not.toContain(other!.token);
  });

  it("troca de senha tem limite de tentativas da senha atual", async () => {
    const id = await createPasswordUser({ email: "dono@exemplo.com", password: PASSWORD });
    for (let i = 0; i < 5; i++) {
      await changePassword(id, {
        currentPassword: `errada-${i}-xx`,
        newPassword: "nova-senha-1234",
        confirmPassword: "nova-senha-1234",
      });
    }
    expect(
      await changePassword(id, {
        currentPassword: PASSWORD,
        newPassword: "nova-senha-1234",
        confirmPassword: "nova-senha-1234",
      }),
    ).toEqual({ ok: false, error: TOO_MANY_ATTEMPTS });
  });

  it("esqueci a senha manda o trabalho para depois da resposta", async () => {
    const mail = new FakeEmailSender();
    setEmailSenderForTests(mail);
    await createPasswordUser({ email: "dono@exemplo.com", password: PASSWORD });
    const tasks: (() => Promise<void>)[] = [];
    await requestPasswordReset("dono@exemplo.com", "1.1.1.1", { defer: (t) => void tasks.push(t) });
    expect(mail.sent).toHaveLength(0);
    expect(tasks).toHaveLength(1);
    await tasks[0]!();
    expect(mail.sent).toHaveLength(1);
  });

  it("usuário desativado depois do pedido não consegue redefinir", async () => {
    const id = await createPasswordUser({
      email: "p@exemplo.com",
      password: PASSWORD,
      role: "prestador",
    });
    const token = await createPasswordResetToken(id);
    await getPrisma().user.update({ where: { id }, data: { active: false } });
    const result = await resetPassword(token, {
      newPassword: "nova-senha-1234",
      confirmPassword: "nova-senha-1234",
    });
    expect(result.ok).toBe(false);
  });
});
