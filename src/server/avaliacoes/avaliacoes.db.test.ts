import { beforeEach, describe, expect, it } from "vitest";
import { FakeEmailSender, setEmailSenderForTests } from "@/lib/email";
import { getPrisma } from "@/lib/db/prisma";
import { parseDateOnly } from "@/lib/dates";
import { countUnread, listAvisos } from "@/server/avisos/avisos";
import type { SessionUser } from "@/server/auth/session";
import { confirmarConclusao, getNegocio, marcarServicoFeito } from "@/server/orcamento/negocio";
import { aceitarOrcamento, enviarOrcamento } from "@/server/orcamento/orcamentos";
import { pegarPedido } from "@/server/pedidos/fluxo";
import { createPedido } from "@/server/pedidos/pedidos";
import { createPasswordUser, resetDatabase } from "@/test/db";
import { createCliente, setupMarketplace } from "@/test/fixtures";
import {
  avaliarServico,
  enviarLembretesAvaliacao,
  firstName,
  listarParaModeracao,
  moderarAvaliacao,
  responderAvaliacao,
  resumoPrestador,
} from "./avaliacoes";

const asUser = async (id: string): Promise<SessionUser> => {
  const u = await getPrisma().user.findUniqueOrThrow({ where: { id } });
  return { id: u.id, name: u.name, email: u.email, role: u.role, mustChangePassword: false };
};

describe("comentários e avaliações", () => {
  let m: Awaited<ReturnType<typeof setupMarketplace>>;
  let cliente: SessionUser;
  let pintor: SessionUser;
  let dono: SessionUser;

  /** Pedido do cliente até "concluído" (ou até fechado, se concluir=false). */
  async function servico(c: SessionUser, concluir = true) {
    const r = await createPedido(c.id, {
      subsegmentoId: m.pintura.id,
      cidadeId: m.sp.id,
      bairro: "Moema",
      descricao: "Pintar a sala inteira, por favor.",
      prazo: "urgente",
    });
    if (!r.ok) throw new Error(r.error);
    const pedidoId = r.data.id;
    await pegarPedido(pintor, pedidoId);
    const now = new Date();
    const data = parseDateOnly(
      new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(
        new Date(now.getTime() + 3 * 864e5),
      ),
    )!;
    const o = await enviarOrcamento(
      pintor,
      pedidoId,
      { valorCentavos: 100000, datas: [data] },
      now,
    );
    if (!o.ok) throw new Error(o.error);
    await aceitarOrcamento(c, o.data.id, data, now);
    if (concluir) {
      const negocio = (await getNegocio(pedidoId))!;
      await marcarServicoFeito(pintor, negocio.id);
      await confirmarConclusao(c, negocio.id);
    }
    return pedidoId;
  }

  beforeEach(async () => {
    await resetDatabase();
    setEmailSenderForTests(new FakeEmailSender());
    m = await setupMarketplace();
    cliente = await asUser(await createCliente("ana@exemplo.com", "Ana Paula Souza"));
    pintor = await asUser(m.prestadorUserId);
    dono = await asUser(
      await createPasswordUser({ email: "dono@exemplo.com", password: "senha-certa-123" }),
    );
  });

  it("cliente avalia o serviço concluído uma vez; aviso de avaliação some", async () => {
    const pedidoId = await servico(cliente);
    expect(
      (await listAvisos(cliente.id)).filter((a) => a.tipo === "pedir_avaliacao" && !a.lidaEm),
    ).toHaveLength(1);
    expect((await avaliarServico(cliente, pedidoId, { nota: 6 })).ok).toBe(false);
    expect((await avaliarServico(cliente, pedidoId, { nota: 0 })).ok).toBe(false);
    expect((await avaliarServico(cliente, pedidoId, { nota: 4.5 })).ok).toBe(false);
    expect(
      (await avaliarServico(cliente, pedidoId, { nota: 5, comentario: "x".repeat(1001) })).ok,
    ).toBe(false);
    expect(
      await avaliarServico(cliente, pedidoId, { nota: 5, comentario: "<b>Ótimo</b> trabalho" }),
    ).toEqual({ ok: true, data: undefined });
    expect(await avaliarServico(cliente, pedidoId, { nota: 1 })).toEqual({
      ok: false,
      error: "Você já avaliou este serviço.",
    });
    expect(
      (await listAvisos(cliente.id)).filter((a) => a.tipo === "pedir_avaliacao" && !a.lidaEm),
    ).toHaveLength(0);
    expect((await listAvisos(pintor.id)).some((a) => a.tipo === "nova_avaliacao")).toBe(true);
  });

  it("não avalia serviço não concluído, de outro cliente, nem sem ser cliente", async () => {
    const fechado = await servico(cliente, false);
    expect((await avaliarServico(cliente, fechado, { nota: 5 })).ok).toBe(false);
    const concluido = await servico(cliente);
    const outro = await asUser(await createCliente("outro@exemplo.com", "Outro"));
    expect(await avaliarServico(outro, concluido, { nota: 1 })).toEqual({
      ok: false,
      error: "Pedido não encontrado.",
    });
    expect((await avaliarServico(pintor, concluido, { nota: 5 })).ok).toBe(false);
    expect((await avaliarServico(dono, concluido, { nota: 5 })).ok).toBe(false);
  });

  it("o banco recusa nota fora de 1 a 5 mesmo sem passar pelo app", async () => {
    const pedidoId = await servico(cliente);
    const negocio = (await getNegocio(pedidoId))!;
    await expect(
      getPrisma().avaliacao.create({
        data: {
          negocioId: negocio.id,
          prestadorId: m.prestador.id,
          clienteId: cliente.id,
          nota: 7,
        },
      }),
    ).rejects.toThrow();
  });

  it("prestador do serviço responde uma vez (inclusive em paralelo); outros não", async () => {
    const pedidoId = await servico(cliente);
    await avaliarServico(cliente, pedidoId, { nota: 4 });
    const avaliacao = await getPrisma().avaliacao.findFirstOrThrow();
    const outroPrestador = await asUser(
      await createPasswordUser({
        email: "x@exemplo.com",
        password: "senha-certa-123",
        role: "prestador",
      }),
    );
    await getPrisma().prestador.create({
      data: { userId: outroPrestador.id, telefone: "5511900000000", documento: "52998224725" },
    });
    expect((await responderAvaliacao(outroPrestador, avaliacao.id, "Obrigado")).ok).toBe(false);
    expect((await responderAvaliacao(cliente, avaliacao.id, "Obrigado")).ok).toBe(false);
    expect((await responderAvaliacao(pintor, avaliacao.id, "")).ok).toBe(false);
    const results = await Promise.all([
      responderAvaliacao(pintor, avaliacao.id, "Obrigado pela confiança!"),
      responderAvaliacao(pintor, avaliacao.id, "Valeu!"),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await getPrisma().respostaAvaliacao.count()).toBe(1);
  });

  it("perfil: média e contagem só das visíveis, mais recente primeiro, sem contato do autor", async () => {
    expect(await resumoPrestador(m.prestador.id)).toMatchObject({
      media: null,
      total: 0,
      items: [],
    });
    const a = await servico(cliente);
    const b = await servico(cliente);
    const c = await servico(cliente);
    await avaliarServico(cliente, a, { nota: 5, comentario: "Excelente" });
    await avaliarServico(cliente, b, { nota: 4 });
    await avaliarServico(cliente, c, { nota: 2, comentario: "Atrasou" });
    expect(await resumoPrestador(m.prestador.id)).toMatchObject({ media: 3.7, total: 3 });

    const ruim = await getPrisma().avaliacao.findFirstOrThrow({ where: { nota: 2 } });
    expect((await moderarAvaliacao(dono, ruim.id, "ocultar", "")).ok).toBe(false);
    expect((await moderarAvaliacao(pintor, ruim.id, "ocultar", "Ofensivo")).ok).toBe(false);
    expect((await moderarAvaliacao(dono, ruim.id, "ocultar", "Linguagem ofensiva")).ok).toBe(true);
    const resumo = await resumoPrestador(m.prestador.id);
    expect(resumo).toMatchObject({ media: 4.5, total: 2 });
    expect(resumo.items.map((i) => i.nota)).toEqual([4, 5]);
    expect(resumo.items[0]!.autor).toBe("Ana");
    expect(JSON.stringify(resumo)).not.toMatch(/ana@exemplo|5511912345678|Souza/);

    expect((await moderarAvaliacao(dono, ruim.id, "reexibir", "Revisado")).ok).toBe(true);
    expect((await resumoPrestador(m.prestador.id)).total).toBe(3);
    const lista = await listarParaModeracao("todas");
    expect(lista.find((x) => x.id === ruim.id)!.moderacoes.map((x) => x.acao)).toEqual([
      "reexibir",
      "ocultar",
    ]);
    expect(firstName("  Maria  Clara ")).toBe("Maria");
  });

  it("lembrete único depois de N dias sem avaliação; com avaliação não lembra", async () => {
    const semAvaliacao = await servico(cliente);
    const comAvaliacao = await servico(cliente);
    await avaliarServico(cliente, comAvaliacao, { nota: 5 });
    const daqui4dias = new Date(Date.now() + 4 * 864e5);
    expect(await enviarLembretesAvaliacao(new Date(), 3)).toBe(0);
    expect(await enviarLembretesAvaliacao(daqui4dias, 3)).toBe(1);
    expect(await enviarLembretesAvaliacao(daqui4dias, 3)).toBe(0);
    const lembretes = (await listAvisos(cliente.id)).filter((a) => a.tipo === "lembrete_avaliacao");
    expect(lembretes).toHaveLength(1);
    expect(lembretes[0]!.link).toBe(`/cliente/pedidos/${semAvaliacao}#avaliar`);
    expect(await countUnread(pintor.id)).toBeGreaterThan(0);
  });
});
