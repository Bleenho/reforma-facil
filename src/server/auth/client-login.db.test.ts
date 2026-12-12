import { beforeEach, describe, expect, it } from "vitest";
import { FakeEmailSender, setEmailSenderForTests } from "@/lib/email";
import { getPrisma } from "@/lib/db/prisma";
import { saveClientePerfil } from "@/server/clientes/clientes";
import { createClientUser, createPasswordUser, ipHeaders, resetDatabase } from "@/test/db";
import { loginWithPassword } from "./login";
import { createPasswordResetToken } from "./password-reset";
import { createEmailConfirmationToken } from "./email-confirmation";
import { canCreateSession, getAuth } from "./auth";
import {
  MAGIC_LINK_SENT,
  requestClientMagicLink,
  safeClientNext,
  sendClientMagicLink,
} from "./client-login";

describe("login do cliente", () => {
  let mail: FakeEmailSender;
  beforeEach(async () => {
    await resetDatabase();
    mail = new FakeEmailSender();
    setEmailSenderForTests(mail);
  });

  it("destino depois do login só pode ser interno", () => {
    expect(safeClientNext("/orcamento?segmento=a&subsegmento=b")).toBe(
      "/orcamento?segmento=a&subsegmento=b",
    );
    expect(safeClientNext("/cliente/pedidos/3")).toBe("/cliente/pedidos/3");
    expect(safeClientNext("https://mal.com")).toBe("/cliente");
    expect(safeClientNext("//mal.com/cliente")).toBe("/cliente");
    expect(safeClientNext("/donos")).toBe("/cliente");
    expect(safeClientNext("/\\mal.com")).toBe("/cliente");
    expect(safeClientNext(null)).toBe("/cliente");
  });

  it("link mágico: e-mail novo vira cliente, entra e o token fica só em hash", async () => {
    await getAuth().api.signInMagicLink({
      body: { email: "nova@exemplo.com", callbackURL: "/cliente" },
      headers: new Headers(),
    });
    expect(mail.sent).toHaveLength(1);
    const url = new URL(mail.sent[0]!.text.match(/https?:\/\/\S+/)![0]);
    const token = url.searchParams.get("token")!;
    expect(token.length).toBeGreaterThan(20);
    const stored = await getPrisma().verification.findMany();
    expect(JSON.stringify(stored)).not.toContain(token);

    const res = await getAuth().api.magicLinkVerify({
      query: { token, callbackURL: "/cliente" },
      headers: new Headers(),
      asResponse: true,
    });
    expect([200, 302]).toContain(res.status);
    const user = await getPrisma().user.findUniqueOrThrow({ where: { email: "nova@exemplo.com" } });
    expect(user.role).toBe("cliente");
    expect(await getPrisma().session.count({ where: { userId: user.id } })).toBe(1);

    // Uso único
    await getAuth().api.magicLinkVerify({
      query: { token, callbackURL: "/cliente" },
      headers: new Headers(),
      asResponse: true,
    });
    expect(await getPrisma().session.count({ where: { userId: user.id } })).toBe(1);
  });

  it("dono, prestador e usuário inativo não recebem link mágico", async () => {
    await createPasswordUser({ email: "dono@exemplo.com", password: "senha-certa-123" });
    await createPasswordUser({
      email: "p@exemplo.com",
      password: "senha-certa-123",
      role: "prestador",
    });
    const inativo = await createClientUser("inativo@exemplo.com");
    await getPrisma().user.update({ where: { id: inativo }, data: { active: false } });
    for (const email of ["dono@exemplo.com", "p@exemplo.com", "inativo@exemplo.com"]) {
      await sendClientMagicLink(email, "http://x/link");
    }
    expect(mail.sent).toHaveLength(0);
    await sendClientMagicLink("cliente-novo@exemplo.com", "http://x/link");
    expect(mail.sent).toHaveLength(1);
  });

  it("sessão só nasce pelo caminho certo para cada papel", async () => {
    const dono = await createPasswordUser({
      email: "dono@exemplo.com",
      password: "senha-certa-123",
    });
    const prestador = await createPasswordUser({
      email: "p@exemplo.com",
      password: "senha-certa-123",
      role: "prestador",
    });
    const cliente = await createClientUser("c@exemplo.com");
    expect(await canCreateSession(dono, "/sign-in/email")).toBe(true);
    expect(await canCreateSession(prestador, "/sign-in/email")).toBe(true);
    expect(await canCreateSession(cliente, "/sign-in/email")).toBe(false);
    for (const path of ["/magic-link/verify", "/callback/:id", "/sign-in/social", undefined]) {
      expect(await canCreateSession(dono, path)).toBe(false);
      expect(await canCreateSession(prestador, path)).toBe(false);
      expect(await canCreateSession(cliente, path)).toBe(true);
    }
    await getPrisma().user.update({ where: { id: cliente }, data: { active: false } });
    expect(await canCreateSession(cliente, "/magic-link/verify")).toBe(false);
  });

  it("pedido do link: resposta neutra, e-mail inválido avisado, limite por e-mail", async () => {
    const sent: string[] = [];
    const sendLink = async (email: string, callbackURL: string) =>
      void sent.push(`${email} ${callbackURL}`);
    expect(await requestClientMagicLink("x", "1.1.1.1", null, { sendLink })).toEqual({
      message: null,
      error: "Informe um e-mail válido.",
    });
    for (let i = 0; i < 5; i++) {
      expect(
        await requestClientMagicLink("Ana@Exemplo.com", "1.1.1.1", "https://mal.com", { sendLink }),
      ).toEqual({
        message: MAGIC_LINK_SENT,
        error: null,
      });
    }
    expect(sent).toEqual(Array(3).fill("ana@exemplo.com /cliente"));
  });

  it("cadastro inicial: cria para si mesmo, valida e não duplica", async () => {
    const cliente = await createClientUser("c@exemplo.com");
    expect((await saveClientePerfil(cliente, { nome: "A", telefone: "11987654321" })).ok).toBe(
      false,
    );
    expect((await saveClientePerfil(cliente, { nome: "Ana", telefone: "123" })).ok).toBe(false);
    expect(
      (await saveClientePerfil(cliente, { nome: "Ana", telefone: "(11) 98765-4321" })).ok,
    ).toBe(true);
    expect(
      (await saveClientePerfil(cliente, { nome: "Ana Maria", telefone: "11987654321" })).ok,
    ).toBe(true);
    const perfis = await getPrisma().clientePerfil.findMany();
    expect(perfis).toHaveLength(1);
    expect(perfis[0]).toMatchObject({ nome: "Ana Maria", telefone: "5511987654321" });
    const dono = await createPasswordUser({
      email: "dono@exemplo.com",
      password: "senha-certa-123",
    });
    expect((await saveClientePerfil(dono, { nome: "Dono", telefone: "11987654321" })).ok).toBe(
      false,
    );
  });

  it("link mágico numa conta não confirmada com senha derruba a senha, as sessões e os links pendentes", async () => {
    // Alguém cadastrou o e-mail de outra pessoa com uma senha dele.
    const id = await createPasswordUser({
      email: "vitima@exemplo.com",
      password: "senha-do-intruso-1",
      role: "cliente",
    });
    await getPrisma().user.update({ where: { id }, data: { emailVerified: false } });
    expect(
      (
        await loginWithPassword(
          { email: "vitima@exemplo.com", password: "senha-do-intruso-1" },
          ipHeaders(),
        )
      ).ok,
    ).toBe(true);
    await createPasswordResetToken(id);
    await createEmailConfirmationToken(id);

    // O dono do e-mail entra pelo link mágico.
    await getAuth().api.signInMagicLink({
      body: { email: "vitima@exemplo.com", callbackURL: "/cliente" },
      headers: new Headers(),
    });
    const token = new URL(mail.sent.at(-1)!.text.match(/https?:\/\/\S+/)![0]).searchParams.get(
      "token",
    )!;
    await getAuth().api.magicLinkVerify({
      query: { token, callbackURL: "/cliente" },
      headers: new Headers(),
      asResponse: true,
    });

    const user = await getPrisma().user.findUniqueOrThrow({ where: { id } });
    expect(user.emailVerified).toBe(true);
    expect(await getPrisma().account.count({ where: { userId: id } })).toBe(0);
    expect(await getPrisma().passwordResetToken.count({ where: { userId: id } })).toBe(0);
    expect(await getPrisma().confirmacaoEmail.count({ where: { userId: id } })).toBe(0);
    // Só a sessão nova do dono do e-mail sobrou.
    expect(await getPrisma().session.count({ where: { userId: id } })).toBe(1);
    expect(
      (
        await loginWithPassword(
          { email: "vitima@exemplo.com", password: "senha-do-intruso-1" },
          ipHeaders("5.5.5.5"),
        )
      ).ok,
    ).toBe(false);
  });
});
