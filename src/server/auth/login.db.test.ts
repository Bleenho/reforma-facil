import { beforeEach, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db/prisma";
import { createClientUser, createPasswordUser, ipHeaders, resetDatabase } from "@/test/db";
import { LOGIN_ERROR, loginWithPassword } from "./login";

const PASSWORD = "senha-certa-123";

describe("login de donos e prestadores", () => {
  beforeEach(resetDatabase);

  it("dono com senha certa entra, cria sessão e vai para a área dos donos", async () => {
    await createPasswordUser({ email: "dono@exemplo.com", password: PASSWORD });
    const result = await loginWithPassword(
      { email: "Dono@Exemplo.com ", password: PASSWORD },
      ipHeaders(),
    );
    expect(result).toEqual({ ok: true, redirectTo: "/donos" });
    expect(await getPrisma().session.count()).toBe(1);
  });

  it("dono no primeiro acesso vai para a troca de senha", async () => {
    await createPasswordUser({
      email: "novo@exemplo.com",
      password: PASSWORD,
      mustChangePassword: true,
    });
    const result = await loginWithPassword(
      { email: "novo@exemplo.com", password: PASSWORD },
      ipHeaders(),
    );
    expect(result).toEqual({ ok: true, redirectTo: "/trocar-senha" });
  });

  it("prestador ativo vai para a área do prestador", async () => {
    await createPasswordUser({ email: "p@exemplo.com", password: PASSWORD, role: "prestador" });
    const result = await loginWithPassword(
      { email: "p@exemplo.com", password: PASSWORD },
      ipHeaders(),
    );
    expect(result).toEqual({ ok: true, redirectTo: "/prestador" });
  });

  it("senha errada e e-mail inexistente dão a mesma mensagem genérica", async () => {
    await createPasswordUser({ email: "dono@exemplo.com", password: PASSWORD });
    const wrong = await loginWithPassword(
      { email: "dono@exemplo.com", password: "errada-errada" },
      ipHeaders(),
    );
    const missing = await loginWithPassword(
      { email: "ninguem@exemplo.com", password: PASSWORD },
      ipHeaders(),
    );
    expect(wrong).toEqual({ ok: false, error: LOGIN_ERROR });
    expect(missing).toEqual({ ok: false, error: LOGIN_ERROR });
    expect(await getPrisma().session.count()).toBe(0);
  });

  it("prestador desativado e cliente sem senha não entram por senha", async () => {
    await createPasswordUser({
      email: "inativo@exemplo.com",
      password: PASSWORD,
      role: "prestador",
      active: false,
    });
    await createClientUser("cliente@exemplo.com");
    expect(
      await loginWithPassword({ email: "inativo@exemplo.com", password: PASSWORD }, ipHeaders()),
    ).toEqual({
      ok: false,
      error: LOGIN_ERROR,
    });
    expect(
      await loginWithPassword({ email: "cliente@exemplo.com", password: PASSWORD }, ipHeaders()),
    ).toEqual({
      ok: false,
      error: LOGIN_ERROR,
    });
  });

  it("bloqueia depois de 5 erros, mesmo com a senha certa, e libera depois do prazo", async () => {
    await createPasswordUser({ email: "dono@exemplo.com", password: PASSWORD });
    const t0 = new Date("2026-11-26T10:00:00Z");
    for (let i = 0; i < 5; i++) {
      await loginWithPassword(
        { email: "dono@exemplo.com", password: "errada-errada" },
        ipHeaders(),
        t0,
      );
    }
    const user = await getPrisma().user.findUniqueOrThrow({ where: { email: "dono@exemplo.com" } });
    expect(user.lockedUntil?.toISOString()).toBe("2026-11-26T10:15:00.000Z");

    const blocked = await loginWithPassword(
      { email: "dono@exemplo.com", password: PASSWORD },
      ipHeaders(),
      new Date("2026-11-26T10:10:00Z"),
    );
    expect(blocked).toEqual({ ok: false, error: LOGIN_ERROR });

    const later = await loginWithPassword(
      { email: "dono@exemplo.com", password: PASSWORD },
      ipHeaders(),
      new Date("2026-11-26T10:16:00Z"),
    );
    expect(later.ok).toBe(true);
  });

  it("login certo zera o contador de erros", async () => {
    await createPasswordUser({ email: "dono@exemplo.com", password: PASSWORD });
    for (let i = 0; i < 3; i++) {
      await loginWithPassword(
        { email: "dono@exemplo.com", password: "errada-errada" },
        ipHeaders(),
      );
    }
    expect(
      (await getPrisma().user.findUniqueOrThrow({ where: { email: "dono@exemplo.com" } }))
        .failedLoginCount,
    ).toBe(3);
    await loginWithPassword({ email: "dono@exemplo.com", password: PASSWORD }, ipHeaders());
    const user = await getPrisma().user.findUniqueOrThrow({ where: { email: "dono@exemplo.com" } });
    expect(user.failedLoginCount).toBe(0);
    expect(user.lockedUntil).toBeNull();
  });

  it("limita tentativas por IP", async () => {
    await createPasswordUser({ email: "dono@exemplo.com", password: PASSWORD });
    for (let i = 0; i < 30; i++) {
      await loginWithPassword(
        { email: `x${i}@exemplo.com`, password: "qualquer" },
        ipHeaders("9.9.9.9"),
      );
    }
    const result = await loginWithPassword(
      { email: "dono@exemplo.com", password: PASSWORD },
      ipHeaders("9.9.9.9"),
    );
    expect(result.ok).toBe(false);
    const otherIp = await loginWithPassword(
      { email: "dono@exemplo.com", password: PASSWORD },
      ipHeaders("8.8.8.8"),
    );
    expect(otherIp.ok).toBe(true);
  });

  it("cliente com senha entra e vai para a área do cliente ou para o destino seguro", async () => {
    await createPasswordUser({ email: "c@exemplo.com", password: PASSWORD, role: "cliente" });
    const home = await loginWithPassword(
      { email: "c@exemplo.com", password: PASSWORD },
      ipHeaders(),
    );
    expect(home).toEqual({ ok: true, redirectTo: "/cliente" });
    const next = await loginWithPassword(
      { email: "c@exemplo.com", password: PASSWORD },
      ipHeaders(),
      new Date(),
      { onlyRoles: ["cliente"], next: "/orcamento?sub=pintura" },
    );
    expect(next).toEqual({ ok: true, redirectTo: "/orcamento?sub=pintura" });
    const evil = await loginWithPassword(
      { email: "c@exemplo.com", password: PASSWORD },
      ipHeaders(),
      new Date(),
      { onlyRoles: ["cliente"], next: "https://mal.com" },
    );
    expect(evil).toEqual({ ok: true, redirectTo: "/cliente" });
  });

  it("cliente é bloqueado depois de 5 erros, como os outros perfis", async () => {
    await createPasswordUser({ email: "c@exemplo.com", password: PASSWORD, role: "cliente" });
    const t0 = new Date("2026-11-26T10:00:00Z");
    for (let i = 0; i < 5; i++) {
      await loginWithPassword(
        { email: "c@exemplo.com", password: "errada-errada" },
        ipHeaders(),
        t0,
      );
    }
    const blocked = await loginWithPassword(
      { email: "c@exemplo.com", password: PASSWORD },
      ipHeaders(),
      new Date("2026-11-26T10:05:00Z"),
    );
    expect(blocked).toEqual({ ok: false, error: LOGIN_ERROR });
  });

  it("cliente inativo ou fora da tela de donos e prestadores recebe a mensagem genérica", async () => {
    await createPasswordUser({
      email: "off@exemplo.com",
      password: PASSWORD,
      role: "cliente",
      active: false,
    });
    await createPasswordUser({ email: "c@exemplo.com", password: PASSWORD, role: "cliente" });
    expect(
      await loginWithPassword({ email: "off@exemplo.com", password: PASSWORD }, ipHeaders()),
    ).toEqual({ ok: false, error: LOGIN_ERROR });
    expect(
      await loginWithPassword(
        { email: "c@exemplo.com", password: PASSWORD },
        ipHeaders(),
        new Date(),
        { onlyRoles: ["dono", "prestador"] },
      ),
    ).toEqual({ ok: false, error: LOGIN_ERROR });
  });
});
