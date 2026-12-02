import { beforeEach, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db/prisma";
import type { SessionUser } from "@/server/auth/session";
import { createPedido } from "@/server/pedidos/pedidos";
import { createPasswordUser, resetDatabase } from "@/test/db";
import { createCliente, setupMarketplace } from "@/test/fixtures";
import { revokeMcpAccess } from "./access";
import { donoFromClaims } from "./server";
import { argsForLog, DONO_TOOLS, runDonoTool } from "./tools";
import { pegarPedido } from "@/server/pedidos/fluxo";

describe("ferramentas do MCP dos donos", () => {
  let dono: SessionUser;
  let m: Awaited<ReturnType<typeof setupMarketplace>>;

  beforeEach(async () => {
    await resetDatabase();
    m = await setupMarketplace();
    const id = await createPasswordUser({
      email: "dono@exemplo.com",
      password: "senha-certa-123",
      name: "Dona Maria",
    });
    dono = {
      id,
      name: "Dona Maria",
      email: "dono@exemplo.com",
      role: "dono",
      mustChangePassword: false,
    };
  });

  it("toda ferramenta tem nome único, título e descrição", () => {
    const names = DONO_TOOLS.map((t) => t.name);
    expect(new Set(names).size).toBe(names.length);
    for (const t of DONO_TOOLS) {
      expect(t.title.length).toBeGreaterThan(3);
      expect(t.description.length).toBeGreaterThan(10);
    }
  });

  it("quem não é dono não usa nenhuma ferramenta", async () => {
    const out = await runDonoTool("listar_segmentos", {}, { ...dono, role: "prestador" });
    expect(out.ok).toBe(false);
  });

  it("leitura não vai para o log; alteração vai, com o dono e o resultado", async () => {
    expect((await runDonoTool("listar_segmentos", {}, dono)).ok).toBe(true);
    expect(await getPrisma().acaoMcp.count()).toBe(0);

    const ok = await runDonoTool("criar_segmento", { nome: "Jardinagem" }, dono);
    expect(ok.ok).toBe(true);
    const dup = await runDonoTool("criar_segmento", { nome: "Jardinagem" }, dono);
    expect(dup).toEqual({ ok: false, error: "Já existe um segmento com esse nome." });

    const logs = await getPrisma().acaoMcp.findMany({ orderBy: { id: "asc" } });
    expect(logs).toHaveLength(2);
    expect(logs[0]).toMatchObject({ userId: dono.id, ferramenta: "criar_segmento", ok: true });
    expect(logs[1]).toMatchObject({ ok: false, erro: "Já existe um segmento com esse nome." });
    expect(JSON.parse(logs[0]!.argumentos)).toEqual({ nome: "Jardinagem" });
  });

  it("argumentos inválidos voltam como erro em português, sem lançar", async () => {
    const out = await runDonoTool("ver_pedido", { pedidoId: "abc" }, dono);
    expect(out.ok).toBe(false);
    const unknown = await runDonoTool("apagar_tudo", {}, dono);
    expect(unknown).toEqual({ ok: false, error: "Ferramenta desconhecida." });
  });

  it("ver_pedido não envia telefone nem e-mail do cliente", async () => {
    const cliente = await createCliente("ana@exemplo.com", "Ana Cliente");
    const p = await createPedido(cliente, {
      subsegmentoId: m.pintura.id,
      cidadeId: m.sp.id,
      bairro: "Moema",
      descricao: "Pintar a sala inteira, por favor.",
      prazo: "urgente",
    });
    if (!p.ok) throw new Error(p.error);
    const out = await runDonoTool("ver_pedido", { pedidoId: p.data.id }, dono);
    expect(out.ok).toBe(true);
    const text = JSON.stringify(out);
    expect(text).toContain("Moema");
    expect(text).not.toContain("ana@exemplo.com");
    const perfil = await getPrisma().clientePerfil.findUnique({ where: { userId: cliente } });
    if (perfil?.telefone) expect(text).not.toContain(perfil.telefone);
  });

  it("ver_prestador não envia o CPF/CNPJ", async () => {
    const out = await runDonoTool("ver_prestador", { prestadorId: m.prestador.id }, dono);
    expect(out.ok).toBe(true);
    expect(JSON.stringify(out)).not.toContain("52998224725");
  });

  it("editar_prestador muda só o que foi enviado", async () => {
    const out = await runDonoTool(
      "editar_prestador",
      { prestadorId: m.prestador.id, nome: "Pintor Novo" },
      dono,
    );
    expect(out.ok).toBe(true);
    const p = await getPrisma().prestador.findUniqueOrThrow({
      where: { id: m.prestador.id },
      select: { telefone: true, documento: true, user: { select: { name: true } } },
    });
    expect(p).toEqual({
      telefone: "5511987654321",
      documento: "52998224725",
      user: { name: "Pintor Novo" },
    });
  });

  it("desativar prestador e moderar comentário usam as mesmas regras das telas", async () => {
    const off = await runDonoTool(
      "ativar_prestador",
      { prestadorId: m.prestador.id, ativo: false },
      dono,
    );
    expect(off.ok).toBe(true);
    const user = await getPrisma().user.findUniqueOrThrow({ where: { id: m.prestadorUserId } });
    expect(user.active).toBe(false);
    const convite = await runDonoTool("gerar_convite", { prestadorId: m.prestador.id }, dono);
    expect(convite).toEqual({ ok: false, error: "Reative o prestador antes de convidar." });
  });

  it("log não guarda CPF/CNPJ nem telefone inteiros", async () => {
    const log = JSON.parse(
      argsForLog({ nome: "João", documento: "529.982.247-25", telefone: "(11) 98888-7777" }),
    );
    expect(log).toEqual({ nome: "João", documento: "***25", telefone: "***77" });
    await runDonoTool(
      "cadastrar_prestador",
      {
        nome: "João Silva",
        email: "joao@exemplo.com",
        telefone: "(11) 98888-7777",
        documento: "529.982.247-25",
      },
      dono,
    );
    const row = await getPrisma().acaoMcp.findFirstOrThrow({
      where: { ferramenta: "cadastrar_prestador" },
    });
    expect(row.argumentos).not.toContain("52998224725");
    expect(row.argumentos).not.toContain("529.982.247-25");
    expect(row.argumentos).not.toContain("98888");
  });

  it("ver_pedido traz conversa e negociação; dono conversa e cancela pelo MCP", async () => {
    const cliente = await createCliente("ana@exemplo.com", "Ana Cliente");
    const p = await createPedido(cliente, {
      subsegmentoId: m.pintura.id,
      cidadeId: m.sp.id,
      bairro: "Moema",
      descricao: "Pintar a sala inteira, por favor.",
      prazo: "urgente",
    });
    if (!p.ok) throw new Error(p.error);
    const pintor = {
      id: m.prestadorUserId,
      name: "Pintor",
      email: "pintor@exemplo.com",
      role: "prestador" as const,
      mustChangePassword: false,
    };
    expect((await pegarPedido(pintor, p.data.id)).ok).toBe(true);

    const msg = await runDonoTool(
      "enviar_mensagem",
      { pedidoId: p.data.id, texto: "Oi, aqui é a equipe." },
      dono,
    );
    expect(msg.ok).toBe(true);
    const detalhe = await runDonoTool("ver_pedido", { pedidoId: p.data.id }, dono);
    expect(detalhe.ok).toBe(true);
    const data = (detalhe as { data: Record<string, unknown> }).data;
    expect(data).toHaveProperty("orcamentos");
    expect(data).toHaveProperty("visitas");
    expect(data).toHaveProperty("negocio");
    expect(JSON.stringify(data.mensagens)).toContain("Oi, aqui é a equipe.");

    const semMotivo = await runDonoTool(
      "cancelar_pedido",
      { pedidoId: p.data.id, motivo: "" },
      dono,
    );
    expect(semMotivo.ok).toBe(false);
    const cancel = await runDonoTool(
      "cancelar_pedido",
      { pedidoId: p.data.id, motivo: "Cliente pediu por telefone." },
      dono,
    );
    expect(cancel.ok).toBe(true);
    const pedido = await getPrisma().pedidoOrcamento.findUniqueOrThrow({
      where: { id: p.data.id },
    });
    expect(pedido.status).toBe("cancelado");
  });

  it("gerar_convite devolve o link e a mensagem pronta do WhatsApp", async () => {
    // O prestador do cenário já tem senha; um recém-cadastrado ainda não.
    const novo = await runDonoTool(
      "cadastrar_prestador",
      {
        nome: "João Silva",
        email: "joao@exemplo.com",
        telefone: "(11) 98888-7777",
        documento: "529.982.247-25",
        subsegmentoIds: [m.pintura.id],
      },
      dono,
    );
    expect(novo.ok).toBe(true);
    const prestadorId = (novo as { data: { id: number } }).data.id;
    const out = await runDonoTool("gerar_convite", { prestadorId }, dono);
    expect(out.ok).toBe(true);
    const data = (out as { data: { link: string; whatsapp: string } }).data;
    expect(data.link).toContain("/convite/");
    expect(data.whatsapp.startsWith("https://wa.me/5511988887777?text=")).toBe(true);
    const log = await getPrisma().acaoMcp.findFirstOrThrow({
      where: { ferramenta: "gerar_convite" },
    });
    expect(log.argumentos).not.toContain("convite/");
  });

  it("listar_pedidos aceita filtros e pagina", async () => {
    const out = await runDonoTool("listar_pedidos", { status: "aberto", pagina: 1 }, dono);
    expect(out).toMatchObject({ ok: true, data: { total: 0, page: 1 } });
  });
});

describe("donoFromClaims", () => {
  beforeEach(resetDatabase);

  /** Cliente OAuth e consentimento do usuário (como depois de "Autorizar"). */
  async function consent(userId: string, clientId = "app-1") {
    const prisma = getPrisma();
    await prisma.oauthClient.upsert({
      where: { clientId },
      update: {},
      create: { id: crypto.randomUUID(), clientId, redirectUris: ["https://claude.ai/cb"] },
    });
    await prisma.oauthConsent.create({
      data: { id: crypto.randomUUID(), clientId, userId, scopes: ["openid"] },
    });
  }

  it("só dono ativo, sem troca de senha pendente e com o aplicativo autorizado", async () => {
    const dono = await createPasswordUser({
      email: "dono@exemplo.com",
      password: "senha-certa-123",
    });
    const inativo = await createPasswordUser({
      email: "off@exemplo.com",
      password: "senha-certa-123",
      active: false,
    });
    const pendente = await createPasswordUser({
      email: "nova@exemplo.com",
      password: "senha-certa-123",
      mustChangePassword: true,
    });
    const prestador = await createPasswordUser({
      email: "p@exemplo.com",
      password: "senha-certa-123",
      role: "prestador",
    });
    for (const id of [dono, inativo, pendente, prestador]) await consent(id);

    expect((await donoFromClaims({ sub: dono, azp: "app-1" }))?.id).toBe(dono);
    expect((await donoFromClaims({ sub: dono, client_id: "app-1" }))?.id).toBe(dono);
    expect(await donoFromClaims({ sub: dono, azp: "outro-app" })).toBeNull();
    expect(await donoFromClaims({ sub: dono })).toBeNull();
    expect(await donoFromClaims({ sub: inativo, azp: "app-1" })).toBeNull();
    expect(await donoFromClaims({ sub: pendente, azp: "app-1" })).toBeNull();
    expect(await donoFromClaims({ sub: prestador, azp: "app-1" })).toBeNull();
    expect(await donoFromClaims({ azp: "app-1" })).toBeNull();
    expect(await donoFromClaims({ sub: 123, azp: "app-1" })).toBeNull();

    await revokeMcpAccess(dono);
    expect(await donoFromClaims({ sub: dono, azp: "app-1" })).toBeNull();
  });
});
