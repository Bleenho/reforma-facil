import { beforeEach, describe, expect, it, vi } from "vitest";
import { FakeEmailSender, setEmailSenderForTests } from "@/lib/email";
import { getPrisma } from "@/lib/db/prisma";
import { loginWithPassword } from "@/server/auth/login";
import { addFotoRascunho, createRascunho } from "@/server/pedidos/rascunhos";
import { MemoryStorage, setStorageForTests } from "@/server/storage/storage";
import { createClientUser, ipHeaders, resetDatabase } from "@/test/db";
import { sampleJpeg, setupMarketplace } from "@/test/fixtures";
import {
  cadastrarClienteComPedido,
  EMAIL_JA_CADASTRADO,
  MUITAS_CONTAS,
} from "./cadastro-com-pedido";
import * as pedidos from "@/server/pedidos/pedidos";

const SENHA = "senha-do-cliente-1";

describe("conta e pedido criados juntos", () => {
  let m: Awaited<ReturnType<typeof setupMarketplace>>;
  let mail: FakeEmailSender;
  let usuariosBase: number;
  let contasBase: number;
  let perfisBase: number;
  beforeEach(async () => {
    await resetDatabase();
    m = await setupMarketplace();
    usuariosBase = await getPrisma().user.count();
    contasBase = await getPrisma().account.count();
    perfisBase = await getPrisma().clientePerfil.count();
    mail = new FakeEmailSender();
    setEmailSenderForTests(mail);
    setStorageForTests(new MemoryStorage());
  });

  const conta = (email = "nova@exemplo.com") => ({
    nome: "Maria Nova",
    telefone: "(11) 98765-4321",
    email,
    senha: SENHA,
  });
  const pedido = () => ({
    subsegmentoId: m.pintura.id,
    cidadeId: m.sp.id,
    bairro: "Moema",
    descricao: "Pintar a sala e dois quartos, paredes brancas.",
    prazo: "uma_semana" as const,
  });
  const opts = (extra: Partial<Parameters<typeof cadastrarClienteComPedido>[2]> = {}) => ({
    ip: "10.0.0.1",
    requestHeaders: ipHeaders(),
    ...extra,
  });

  it("conta nova: cria cliente, perfil, pedido e fotos, abre a sessão e manda a confirmação", async () => {
    const rascunho = await createRascunho();
    await addFotoRascunho(rascunho.id, await sampleJpeg(200, 200));
    const result = await cadastrarClienteComPedido(
      conta(),
      pedido(),
      opts({ rascunhoToken: rascunho.token }),
    );
    if (!result.ok) throw new Error(result.error);
    expect(result.data.sessaoAberta).toBe(true);

    const prisma = getPrisma();
    const user = await prisma.user.findUniqueOrThrow({
      where: { email: "nova@exemplo.com" },
      include: { clientePerfil: true, accounts: true, pedidos: { include: { fotos: true } } },
    });
    expect(user).toMatchObject({ role: "cliente", emailVerified: false, active: true });
    expect(user.clientePerfil).toMatchObject({ nome: "Maria Nova", telefone: "5511987654321" });
    expect(user.accounts).toHaveLength(1);
    expect(user.accounts[0]!.password).not.toContain(SENHA);
    expect(user.pedidos).toHaveLength(1);
    expect(user.pedidos[0]!.id).toBe(result.data.pedidoId);
    expect(user.pedidos[0]!.fotos).toHaveLength(1);
    expect(await prisma.rascunhoPedido.count()).toBe(0);
    expect(await prisma.session.count({ where: { userId: user.id } })).toBe(1);
    // E-mail de confirmação (e não trava o pedido).
    const confirmacao = mail.sent.find((e) => e.subject.startsWith("Confirme seu e-mail"));
    expect(confirmacao?.to).toBe("nova@exemplo.com");
    // Depois, entra com a mesma senha.
    expect(
      (
        await loginWithPassword(
          { email: "nova@exemplo.com", password: SENHA },
          ipHeaders("2.2.2.2"),
        )
      ).ok,
    ).toBe(true);
  });

  it("e-mail que já tem cadastro: mensagem fixa, nada novo é criado e nada vaza", async () => {
    await createClientUser("existe@exemplo.com", "Fulana Antiga");
    const result = await cadastrarClienteComPedido(conta("Existe@Exemplo.com"), pedido(), opts());
    expect(result).toEqual({ ok: false, error: EMAIL_JA_CADASTRADO });
    expect(JSON.stringify(result)).not.toContain("Fulana");
    expect(await getPrisma().pedidoOrcamento.count()).toBe(0);
    expect(await getPrisma().user.count()).toBe(usuariosBase + 1);
    expect(await getPrisma().account.count()).toBe(contasBase);
  });

  it("dois cadastros ao mesmo tempo com o mesmo e-mail: só um vale", async () => {
    const results = await Promise.all([
      cadastrarClienteComPedido(conta(), pedido(), opts({ ip: "1.1.1.1" })),
      cadastrarClienteComPedido(conta(), pedido(), opts({ ip: "2.2.2.2" })),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(results.find((r) => !r.ok)).toEqual({ ok: false, error: EMAIL_JA_CADASTRADO });
    expect(await getPrisma().pedidoOrcamento.count()).toBe(1);
  });

  it("falha no meio da transação não deixa usuário nem pedido", async () => {
    const original = pedidos.criarPedidoTx;
    const spy = vi.spyOn(pedidos, "criarPedidoTx").mockImplementation(async (tx, ...args) => {
      await original(tx, ...args);
      throw new Error("falha forçada");
    });
    await expect(cadastrarClienteComPedido(conta(), pedido(), opts())).rejects.toThrow(
      "falha forçada",
    );
    spy.mockRestore();
    expect(await getPrisma().user.count()).toBe(usuariosBase);
    expect(await getPrisma().clientePerfil.count()).toBe(perfisBase);
    expect(await getPrisma().pedidoOrcamento.count()).toBe(0);
    expect(await getPrisma().account.count()).toBe(contasBase);
  });

  it("valida nome, telefone, e-mail, senha e pedido antes de criar qualquer coisa", async () => {
    const bad = [
      { ...conta(), nome: "A" },
      { ...conta(), telefone: "123" },
      { ...conta(), email: "isso-nao-e-email" },
      { ...conta(), senha: "curta" },
    ];
    for (const c of bad) {
      expect((await cadastrarClienteComPedido(c, pedido(), opts())).ok).toBe(false);
    }
    expect((await cadastrarClienteComPedido(conta(), { ...pedido(), bairro: "" }, opts())).ok).toBe(
      false,
    );
    expect(await getPrisma().user.count()).toBe(usuariosBase);
  });

  it("limita contas novas por IP por hora", async () => {
    const results = [];
    for (let i = 0; i < 6; i++) {
      results.push(
        await cadastrarClienteComPedido(
          conta(`c${i}@exemplo.com`),
          pedido(),
          opts({ ip: "3.3.3.3" }),
        ),
      );
    }
    expect(results.filter((r) => r.ok)).toHaveLength(5);
    expect(results[5]).toEqual({ ok: false, error: MUITAS_CONTAS });
  });
});
