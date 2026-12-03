import { beforeEach, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db/prisma";
import { verifyPassword } from "@/server/auth/password";
import { resetDatabase } from "@/test/db";
import { readOwnerConfig, seedOwners } from "./owners";

const env = {
  OWNER_EMAIL_1: "Dono1@Exemplo.com",
  OWNER_EMAIL_2: "dono2@exemplo.com",
  OWNER_EMAIL_3: "dono3@exemplo.com",
  OWNER_INITIAL_PASSWORD: "senha-inicial-forte",
};

describe("seed dos donos", () => {
  beforeEach(resetDatabase);

  it("cria os três donos com senha em hash e troca obrigatória", async () => {
    const result = await seedOwners(getPrisma(), env);
    expect(result).toEqual({ created: 3, existing: 0 });

    const users = await getPrisma().user.findMany({
      include: { accounts: true },
      orderBy: { email: "asc" },
    });
    expect(users.map((u) => u.email)).toEqual([
      "dono1@exemplo.com",
      "dono2@exemplo.com",
      "dono3@exemplo.com",
    ]);
    for (const user of users) {
      expect(user.role).toBe("dono");
      expect(user.mustChangePassword).toBe(true);
      const hash = user.accounts[0]!.password!;
      expect(hash).not.toContain(env.OWNER_INITIAL_PASSWORD);
      expect(hash.startsWith("$argon2id$")).toBe(true);
      expect(await verifyPassword({ hash, password: env.OWNER_INITIAL_PASSWORD })).toBe(true);
    }
  });

  it("rodar duas vezes não duplica nem sobrescreve a senha já trocada", async () => {
    await seedOwners(getPrisma(), env);
    const account = await getPrisma().account.findFirstOrThrow({
      where: { user: { email: "dono2@exemplo.com" } },
    });
    await getPrisma().account.update({
      where: { id: account.id },
      data: { password: "hash-trocado" },
    });

    const second = await seedOwners(getPrisma(), env);
    expect(second).toEqual({ created: 0, existing: 3 });
    expect(await getPrisma().user.count()).toBe(3);
    const after = await getPrisma().account.findUniqueOrThrow({ where: { id: account.id } });
    expect(after.password).toBe("hash-trocado");
  });

  it("donos 2 e 3 podem vir depois: rodar de novo cria só quem falta", async () => {
    const first = await seedOwners(getPrisma(), {
      ...env,
      OWNER_EMAIL_2: "",
      OWNER_EMAIL_3: undefined,
    });
    expect(first).toEqual({ created: 1, existing: 0 });
    const second = await seedOwners(getPrisma(), env);
    expect(second).toEqual({ created: 2, existing: 1 });
    expect(await getPrisma().user.count({ where: { role: "dono" } })).toBe(3);
  });

  it("falha com erro claro, sem mostrar valores, se faltar variável", async () => {
    expect(() => readOwnerConfig({ ...env, OWNER_INITIAL_PASSWORD: undefined })).toThrow(
      /OWNER_INITIAL_PASSWORD/,
    );
    try {
      readOwnerConfig({ ...env, OWNER_INITIAL_PASSWORD: "" });
    } catch (error) {
      expect(String(error)).not.toContain("dono2@exemplo.com");
    }
    await expect(seedOwners(getPrisma(), { ...env, OWNER_EMAIL_1: undefined })).rejects.toThrow(
      /OWNER_EMAIL_1/,
    );
    expect(await getPrisma().user.count()).toBe(0);
  });

  it("recusa senha inicial fraca e e-mails repetidos", () => {
    expect(() => readOwnerConfig({ ...env, OWNER_INITIAL_PASSWORD: "curta" })).toThrow(/fraca/);
    expect(() => readOwnerConfig({ ...env, OWNER_EMAIL_2: "DONO1@exemplo.com" })).toThrow(
      /diferentes/,
    );
  });
});
