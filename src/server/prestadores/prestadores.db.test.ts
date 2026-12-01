import { beforeEach, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db/prisma";
import { hashToken } from "@/lib/tokens";
import { loginWithPassword } from "@/server/auth/login";
import { getSessionUser } from "@/server/auth/session";
import { seedSegmentos } from "@/server/seed/segmentos";
import { createClientUser, createPasswordUser, ipHeaders, resetDatabase } from "@/test/db";
import {
  acceptInvite,
  conviteStatus,
  createInvite,
  findValidInvite,
  INVALID_INVITE,
} from "./convites";
import {
  addCidade,
  createPrestador,
  getPrestador,
  listCidadesAtendidas,
  removeCidade,
  setPrestadorAtivo,
  tidyCityName,
  updatePrestador,
} from "./prestadores";

const base = {
  nome: "João da Silva",
  email: "Joao@Exemplo.com",
  telefone: "(11) 98765-4321",
  documento: "529.982.247-25",
};

async function subIds(...nomes: string[]) {
  const subs = await getPrisma().subsegmento.findMany({ where: { nome: { in: nomes } } });
  return subs.map((s) => s.id);
}

describe("cadastro de prestadores", () => {
  beforeEach(async () => {
    await resetDatabase();
    await seedSegmentos(getPrisma());
  });

  it("cria com dados normalizados e subsegmentos", async () => {
    const ids = await subIds("Pintura", "Elétrica");
    const result = await createPrestador({ ...base, subsegmentoIds: ids });
    if (!result.ok) throw new Error(result.error);
    const p = await getPrestador(result.data.id);
    expect(p).toMatchObject({
      telefone: "5511987654321",
      documento: "52998224725",
      user: { name: "João da Silva", email: "joao@exemplo.com", active: true, accounts: [] },
    });
    expect(p!.subsegmentos.map((s) => s.subsegmentoId).sort()).toEqual(ids.sort());
    const user = await getPrisma().user.findUniqueOrThrow({ where: { email: "joao@exemplo.com" } });
    expect(user.role).toBe("prestador");
  });

  it("valida nome, e-mail, telefone e documento", async () => {
    expect((await createPrestador({ ...base, nome: "" })).ok).toBe(false);
    expect(await createPrestador({ ...base, email: "nao-e-email" })).toEqual({
      ok: false,
      error: "Informe um e-mail válido.",
    });
    expect(await createPrestador({ ...base, telefone: "123" })).toEqual({
      ok: false,
      error: "Informe um telefone válido com DDD.",
    });
    expect(await createPrestador({ ...base, documento: "111.111.111-11" })).toEqual({
      ok: false,
      error: "Informe um CPF ou CNPJ válido.",
    });
  });

  it("recusa e-mail já usado e subsegmento inativo ou inexistente", async () => {
    await createClientUser("joao@exemplo.com");
    expect(await createPrestador(base)).toEqual({
      ok: false,
      error: "Já existe um usuário com esse e-mail.",
    });

    const [pintura] = await subIds("Pintura");
    await getPrisma().subsegmento.update({ where: { id: pintura! }, data: { ativo: false } });
    const other = { ...base, email: "outro@exemplo.com" };
    expect(await createPrestador({ ...other, subsegmentoIds: [pintura!] })).toEqual({
      ok: false,
      error: "Escolha só subsegmentos ativos.",
    });
    expect((await createPrestador({ ...other, subsegmentoIds: [999999] })).ok).toBe(false);
  });

  it("edita e troca subsegmentos; mantém um ligado que ficou inativo", async () => {
    const [pintura, eletrica, hidraulica] = await subIds("Pintura", "Elétrica", "Hidráulica");
    const created = await createPrestador({ ...base, subsegmentoIds: [pintura!, eletrica!] });
    if (!created.ok) throw new Error("setup");
    await getPrisma().subsegmento.update({ where: { id: pintura! }, data: { ativo: false } });

    const result = await updatePrestador(created.data.id, {
      ...base,
      nome: "João S.",
      subsegmentoIds: [pintura!, hidraulica!],
    });
    expect(result).toEqual({ ok: true, data: undefined });
    const p = await getPrestador(created.data.id);
    expect(p!.user.name).toBe("João S.");
    expect(p!.subsegmentos.map((s) => s.subsegmentoId).sort()).toEqual(
      [pintura!, hidraulica!].sort(),
    );
  });

  it("cidades: normaliza, não duplica, remove e lista só as de prestadores ativos", async () => {
    const created = await createPrestador(base);
    if (!created.ok) throw new Error("setup");
    const id = created.data.id;
    expect(tidyCityName("  são   josé dos campos ")).toBe("São José dos Campos");

    await addCidade(id, { nome: "são paulo", uf: "SP" });
    await addCidade(id, { nome: "São Paulo", uf: "SP" });
    await addCidade(id, { nome: "Campinas", uf: "SP" });
    expect((await addCidade(id, { nome: "X", uf: "ZZ" })).ok).toBe(false);
    expect(await getPrisma().cidade.count()).toBe(2);
    expect((await listCidadesAtendidas()).map((c) => c.slug)).toEqual([
      "campinas-sp",
      "sao-paulo-sp",
    ]);

    const campinas = await getPrisma().cidade.findUniqueOrThrow({ where: { slug: "campinas-sp" } });
    await removeCidade(id, campinas.id);
    expect((await listCidadesAtendidas()).map((c) => c.slug)).toEqual(["sao-paulo-sp"]);

    await setPrestadorAtivo(id, false);
    expect(await listCidadesAtendidas()).toEqual([]);
  });
});

describe("convite do prestador", () => {
  let prestadorId: number;
  let donoId: string;

  beforeEach(async () => {
    await resetDatabase();
    donoId = await createPasswordUser({ email: "dono@exemplo.com", password: "senha-certa-123" });
    const created = await createPrestador(base);
    if (!created.ok) throw new Error("setup");
    prestadorId = created.data.id;
  });

  const tokenOf = (link: string) => link.split("/convite/")[1]!;

  it("gera link com token forte; só o hash vai para o banco; vale 1 dia", async () => {
    const t0 = new Date("2026-11-26T10:00:00Z");
    const result = await createInvite(prestadorId, donoId, t0);
    if (!result.ok) throw new Error(result.error);
    const token = tokenOf(result.data.link);
    expect(token.length).toBeGreaterThan(30);
    const stored = await getPrisma().convitePrestador.findFirstOrThrow();
    expect(stored.tokenHash).toBe(hashToken(token));
    expect(JSON.stringify(stored)).not.toContain(token);
    expect(stored.expiresAt.toISOString()).toBe("2026-11-27T10:00:00.000Z");

    expect(await findValidInvite(token, new Date("2026-11-27T09:59:00Z"))).toEqual({
      name: "João da Silva",
      email: "joao@exemplo.com",
    });
    expect(await findValidInvite(token, new Date("2026-11-27T10:00:01Z"))).toBeNull();
  });

  it("prestador cria a senha e entra com e-mail e senha; segundo uso é recusado", async () => {
    const result = await createInvite(prestadorId, donoId);
    if (!result.ok) throw new Error("setup");
    const token = tokenOf(result.data.link);
    expect(
      await acceptInvite(token, {
        password: "senha-do-joao-1",
        confirmPassword: "senha-do-joao-1",
      }),
    ).toEqual({
      ok: true,
      data: { email: "joao@exemplo.com" },
    });
    expect(
      await loginWithPassword(
        { email: "joao@exemplo.com", password: "senha-do-joao-1" },
        ipHeaders(),
      ),
    ).toEqual({
      ok: true,
      redirectTo: "/prestador",
    });
    expect(
      await acceptInvite(token, {
        password: "outra-senha-123",
        confirmPassword: "outra-senha-123",
      }),
    ).toEqual({
      ok: false,
      error: INVALID_INVITE,
    });
    const account = await getPrisma().account.findFirstOrThrow({
      where: { providerId: "credential", user: { email: "joao@exemplo.com" } },
    });
    expect(account.password).not.toContain("senha-do-joao-1");
  });

  it("convite vencido é recusado; novo convite invalida o anterior", async () => {
    const t0 = new Date("2026-11-26T10:00:00Z");
    const first = await createInvite(prestadorId, donoId, t0);
    if (!first.ok) throw new Error("setup");
    const late = new Date("2026-11-27T11:00:00Z");
    expect(
      (
        await acceptInvite(
          tokenOf(first.data.link),
          { password: "senha-do-joao-1", confirmPassword: "senha-do-joao-1" },
          late,
        )
      ).ok,
    ).toBe(false);

    const second = await createInvite(prestadorId, donoId, late);
    const third = await createInvite(prestadorId, donoId, late);
    if (!second.ok || !third.ok) throw new Error("setup");
    expect(await findValidInvite(tokenOf(second.data.link), late)).toBeNull();
    expect(await findValidInvite(tokenOf(third.data.link), late)).not.toBeNull();
    const statuses = (await getPrisma().convitePrestador.findMany({ orderBy: { id: "asc" } })).map(
      (c) => conviteStatus(c, late),
    );
    expect(statuses).toEqual(["expirado", "revogado", "pendente"]);
  });

  it("duas submissões ao mesmo tempo criam uma senha só", async () => {
    const result = await createInvite(prestadorId, donoId);
    if (!result.ok) throw new Error("setup");
    const token = tokenOf(result.data.link);
    const results = await Promise.all([
      acceptInvite(token, { password: "primeira-senha-1", confirmPassword: "primeira-senha-1" }),
      acceptInvite(token, { password: "segunda-senha-22", confirmPassword: "segunda-senha-22" }),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(
      await getPrisma().account.count({
        where: { providerId: "credential", user: { email: "joao@exemplo.com" } },
      }),
    ).toBe(1);
  });

  it("não convida prestador desativado nem quem já tem senha", async () => {
    await setPrestadorAtivo(prestadorId, false);
    expect((await createInvite(prestadorId, donoId)).ok).toBe(false);
    await setPrestadorAtivo(prestadorId, true);
    const result = await createInvite(prestadorId, donoId);
    if (!result.ok) throw new Error("setup");
    await acceptInvite(tokenOf(result.data.link), {
      password: "senha-do-joao-1",
      confirmPassword: "senha-do-joao-1",
    });
    expect((await createInvite(prestadorId, donoId)).ok).toBe(false);
  });

  it("desativar derruba a sessão aberta, revoga convites e bloqueia o login", async () => {
    const result = await createInvite(prestadorId, donoId);
    if (!result.ok) throw new Error("setup");
    await acceptInvite(tokenOf(result.data.link), {
      password: "senha-do-joao-1",
      confirmPassword: "senha-do-joao-1",
    });
    await loginWithPassword(
      { email: "joao@exemplo.com", password: "senha-do-joao-1" },
      ipHeaders(),
    );
    const session = await getPrisma().session.findFirstOrThrow();

    await setPrestadorAtivo(prestadorId, false);
    expect(await getPrisma().session.count()).toBe(0);
    expect(
      await getSessionUser(new Headers({ cookie: `better-auth.session_token=${session.token}` })),
    ).toBeNull();
    expect(
      (
        await loginWithPassword(
          { email: "joao@exemplo.com", password: "senha-do-joao-1" },
          ipHeaders(),
        )
      ).ok,
    ).toBe(false);

    await setPrestadorAtivo(prestadorId, true);
    expect(
      (
        await loginWithPassword(
          { email: "joao@exemplo.com", password: "senha-do-joao-1" },
          ipHeaders(),
        )
      ).ok,
    ).toBe(true);
  });
});

describe("revisão de segurança dos prestadores", () => {
  let prestadorId: number;
  let donoId: string;
  beforeEach(async () => {
    await resetDatabase();
    donoId = await createPasswordUser({ email: "dono@exemplo.com", password: "senha-certa-123" });
    const created = await createPrestador(base);
    if (!created.ok) throw new Error("setup");
    prestadorId = created.data.id;
  });

  it("corrigir o telefone ou o e-mail cancela o convite mandado para o contato antigo", async () => {
    const invite = await createInvite(prestadorId, donoId);
    if (!invite.ok) throw new Error("setup");
    const token = invite.data.link.split("/convite/")[1]!;
    await updatePrestador(prestadorId, { ...base, telefone: "(21) 99876-5432" });
    expect(await findValidInvite(token)).toBeNull();
  });

  it("trocar o e-mail derruba sessões e links de redefinição abertos", async () => {
    const p = await getPrestador(prestadorId);
    const userId = p!.user.id;
    await getPrisma().passwordResetToken.create({
      data: { userId, tokenHash: "x", expiresAt: new Date(Date.now() + 3600_000) },
    });
    await getPrisma().session.create({
      data: { id: "s1", token: "t1", userId, expiresAt: new Date(Date.now() + 3600_000) },
    });
    await updatePrestador(prestadorId, { ...base, email: "novo@exemplo.com" });
    expect(await getPrisma().session.count({ where: { userId } })).toBe(0);
    expect((await getPrisma().passwordResetToken.findFirstOrThrow()).usedAt).not.toBeNull();
  });

  it("desativar invalida links de redefinição abertos", async () => {
    const userId = (await getPrestador(prestadorId))!.user.id;
    await getPrisma().passwordResetToken.create({
      data: { userId, tokenHash: "y", expiresAt: new Date(Date.now() + 3600_000) },
    });
    await setPrestadorAtivo(prestadorId, false);
    expect((await getPrisma().passwordResetToken.findFirstOrThrow()).usedAt).not.toBeNull();
  });

  it("dois convites gerados ao mesmo tempo deixam só um valendo", async () => {
    const [a, b] = await Promise.all([
      createInvite(prestadorId, donoId),
      createInvite(prestadorId, donoId),
    ]);
    if (!a.ok || !b.ok) throw new Error("setup");
    const pendentes = await getPrisma().convitePrestador.count({
      where: { usedAt: null, revokedAt: null },
    });
    expect(pendentes).toBe(1);
  });

  it("aceitar convite inventado é recusado e tem limite por IP", async () => {
    const input = { password: "senha-qualquer-1", confirmPassword: "senha-qualquer-1" };
    expect(await acceptInvite("token-inventado", input, new Date(), "7.7.7.7")).toEqual({
      ok: false,
      error: INVALID_INVITE,
    });
    for (let i = 0; i < 20; i++) await acceptInvite(`inventado-${i}`, input, new Date(), "7.7.7.7");
    expect(await acceptInvite("x", input, new Date(), "7.7.7.7")).toMatchObject({
      ok: false,
      error: expect.stringMatching(/Muitas tentativas/),
    });
  });
});
