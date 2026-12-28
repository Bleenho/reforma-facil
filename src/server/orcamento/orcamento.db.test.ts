import { beforeEach, describe, expect, it } from "vitest";
import { FakeEmailSender, setEmailSenderForTests } from "@/lib/email";
import { getPrisma } from "@/lib/db/prisma";
import { parseDateOnly, parseDateTimeLocal } from "@/lib/dates";
import { listAvisos } from "@/server/avisos/avisos";
import type { SessionUser } from "@/server/auth/session";
import { painelDonos } from "@/server/donos/painel";
import { filaDoPrestador } from "@/server/pedidos/consultas";
import { pegarPedido } from "@/server/pedidos/fluxo";
import { createPedido } from "@/server/pedidos/pedidos";
import { createPasswordUser, resetDatabase } from "@/test/db";
import { createCliente, setupMarketplace } from "@/test/fixtures";
import {
  cancelarServico,
  confirmarConclusao,
  getNegocio,
  marcarServicoFeito,
  remarcarServico,
  valorFechadoNoPeriodo,
} from "./negocio";
import {
  aceitarOrcamento,
  contraproposta,
  enviarOrcamento,
  listOrcamentos,
  recusarOrcamento,
  responderContraproposta,
} from "./orcamentos";
import { planoEntradaEParcelas, planoEntradaERestante } from "./plano";
import { cancelarVisita, proporVisita, responderVisita, visitaAtiva } from "./visitas";

const NOW = new Date("2026-11-26T15:00:00Z");
const d = (s: string) => parseDateOnly(s)!;

const asUser = async (id: string): Promise<SessionUser> => {
  const u = await getPrisma().user.findUniqueOrThrow({ where: { id } });
  return { id: u.id, name: u.name, email: u.email, role: u.role, mustChangePassword: false };
};

describe("orçamento e fechamento", () => {
  let m: Awaited<ReturnType<typeof setupMarketplace>>;
  let cliente: SessionUser;
  let pintor: SessionUser;
  let pintor2: SessionUser;
  let pedidoId: number;
  const status = async () =>
    (await getPrisma().pedidoOrcamento.findUniqueOrThrow({ where: { id: pedidoId } })).status;

  beforeEach(async () => {
    await resetDatabase();
    setEmailSenderForTests(new FakeEmailSender());
    m = await setupMarketplace();
    cliente = await asUser(await createCliente());
    pintor = await asUser(m.prestadorUserId);
    const p2 = await createPasswordUser({
      email: "p2@exemplo.com",
      password: "senha-certa-123",
      role: "prestador",
      name: "Pintor Dois",
    });
    await getPrisma().prestador.create({
      data: {
        userId: p2,
        telefone: "5511911112222",
        documento: "52998224725",
        subsegmentos: { create: [{ subsegmentoId: m.pintura.id }] },
        cidades: { create: [{ cidadeId: m.sp.id }] },
      },
    });
    pintor2 = await asUser(p2);
    const r = await createPedido(cliente.id, {
      subsegmentoId: m.pintura.id,
      cidadeId: m.sp.id,
      bairro: "Moema",
      descricao: "Pintar a sala inteira, por favor.",
      prazo: "urgente",
    });
    if (!r.ok) throw new Error(r.error);
    pedidoId = r.data.id;
    expect((await pegarPedido(pintor, pedidoId)).ok).toBe(true);
  });

  it("visita: prestador propõe, cliente sugere outro horário, prestador confirma; cancelar volta para 'pego'", async () => {
    expect(
      (await proporVisita(cliente, pedidoId, parseDateTimeLocal("2026-11-28T10:00"), NOW)).ok,
    ).toBe(false);
    expect(
      (await proporVisita(pintor, pedidoId, parseDateTimeLocal("2026-11-26T12:10"), NOW)).ok,
    ).toBe(false); // passado
    expect(
      (await proporVisita(pintor, pedidoId, parseDateTimeLocal("2026-11-28T10:00"), NOW)).ok,
    ).toBe(true);
    expect((await listAvisos(cliente.id)).some((a) => a.tipo === "visita")).toBe(true);
    expect(
      (await proporVisita(cliente, pedidoId, parseDateTimeLocal("2026-11-29T15:00"), NOW)).ok,
    ).toBe(true);
    const v = (await visitaAtiva(pedidoId, m.prestador.id))!;
    expect(v.propostaPorId).toBe(cliente.id);
    expect((await responderVisita(cliente, v.id, true)).ok).toBe(false); // quem propôs não responde
    expect((await responderVisita(pintor2, v.id, true)).ok).toBe(false); // outro prestador
    expect((await responderVisita(pintor, v.id, true)).ok).toBe(true);
    expect(await status()).toBe("visita_marcada");
    expect((await cancelarVisita(cliente, v.id)).ok).toBe(true);
    expect(await status()).toBe("pego");
    expect(await visitaAtiva(pedidoId, m.prestador.id)).toBeNull();
  });

  it("orçamento: valida, cliente aceita uma das datas e o negócio fecha", async () => {
    expect(
      (
        await enviarOrcamento(
          cliente,
          pedidoId,
          { valorCentavos: 100000, datas: [d("2026-12-01")] },
          NOW,
        )
      ).ok,
    ).toBe(false);
    expect(
      (await enviarOrcamento(pintor, pedidoId, { valorCentavos: 0, datas: [d("2026-12-01")] }, NOW))
        .ok,
    ).toBe(false);
    expect(
      (await enviarOrcamento(pintor, pedidoId, { valorCentavos: 100000, datas: [] }, NOW)).ok,
    ).toBe(false);
    expect(
      (
        await enviarOrcamento(
          pintor,
          pedidoId,
          { valorCentavos: 100000, datas: [d("2026-11-01")] },
          NOW,
        )
      ).ok,
    ).toBe(false);
    expect(
      (
        await enviarOrcamento(
          pintor2,
          pedidoId,
          { valorCentavos: 100000, datas: [d("2026-12-01")] },
          NOW,
        )
      ).ok,
    ).toBe(false);

    const sent = await enviarOrcamento(
      pintor,
      pedidoId,
      {
        valorCentavos: 150000,
        datas: [d("2026-12-01"), d("2026-12-03")],
        observacao: "Material incluso",
      },
      NOW,
    );
    if (!sent.ok) throw new Error(sent.error);
    expect(await status()).toBe("orcado");
    expect((await listAvisos(cliente.id)).some((a) => a.tipo === "orcamento_recebido")).toBe(true);

    expect((await aceitarOrcamento(cliente, sent.data.id, d("2026-12-02"), NOW)).ok).toBe(false); // data fora
    expect((await aceitarOrcamento(pintor, sent.data.id, d("2026-12-03"), NOW)).ok).toBe(false); // não é o cliente
    expect((await aceitarOrcamento(cliente, sent.data.id, d("2026-12-03"), NOW)).ok).toBe(true);
    expect(await status()).toBe("fechado");
    const negocio = await getNegocio(pedidoId);
    expect(negocio).toMatchObject({ valorCentavos: 150000, situacao: "agendado" });
    expect(negocio!.dataServico.toISOString()).toBe(d("2026-12-03").toISOString());
    expect((await listAvisos(pintor.id)).some((a) => a.tipo === "negocio_fechado")).toBe(true);
    // Aceitar de novo não cria outro negócio.
    expect((await aceitarOrcamento(cliente, sent.data.id, d("2026-12-03"), NOW)).ok).toBe(false);
  });

  it("negociação: contraproposta recusada volta ao original; aceita fecha com o valor e a data novos", async () => {
    const sent = await enviarOrcamento(
      pintor,
      pedidoId,
      { valorCentavos: 200000, datas: [d("2026-12-01")] },
      NOW,
    );
    if (!sent.ok) throw new Error("setup");
    expect(
      (await contraproposta(cliente, sent.data.id, { valorCentavos: null, datas: [] }, NOW)).ok,
    ).toBe(false);
    expect(
      (
        await contraproposta(
          cliente,
          sent.data.id,
          { valorCentavos: 150000, datas: [d("2026-12-05")], mensagem: "Pode ser?" },
          NOW,
        )
      ).ok,
    ).toBe(true);
    expect(await status()).toBe("em_negociacao");
    expect(
      (await contraproposta(cliente, sent.data.id, { valorCentavos: 140000, datas: [] }, NOW)).ok,
    ).toBe(false); // já há uma pendente

    let rodada = (await listOrcamentos(pedidoId, NOW))[0]!.rodadas[0]!;
    expect((await responderContraproposta(pintor2, rodada.id, true, d("2026-12-05"), NOW)).ok).toBe(
      false,
    );
    expect((await responderContraproposta(pintor, rodada.id, false, null, NOW)).ok).toBe(true);
    expect(await status()).toBe("orcado");
    expect((await listOrcamentos(pedidoId, NOW))[0]!.situacao).toBe("enviado");

    expect(
      (
        await contraproposta(
          cliente,
          sent.data.id,
          { valorCentavos: 180000, datas: [d("2026-12-06"), d("2026-12-07")] },
          NOW,
        )
      ).ok,
    ).toBe(true);
    rodada = (await listOrcamentos(pedidoId, NOW))[0]!.rodadas.find(
      (r) => r.situacao === "pendente",
    )!;
    expect((await responderContraproposta(pintor, rodada.id, true, d("2026-12-01"), NOW)).ok).toBe(
      false,
    ); // data da contraproposta
    expect((await responderContraproposta(pintor, rodada.id, true, d("2026-12-07"), NOW)).ok).toBe(
      true,
    );
    expect(await status()).toBe("fechado");
    expect(await getNegocio(pedidoId)).toMatchObject({ valorCentavos: 180000 });
  });

  it("validade: orçamento vencido não pode ser aceito e fica como vencido", async () => {
    const sent = await enviarOrcamento(
      pintor,
      pedidoId,
      { valorCentavos: 100000, datas: [d("2026-12-20")], validadeDias: 2 },
      NOW,
    );
    if (!sent.ok) throw new Error("setup");
    const later = new Date("2026-11-30T15:00:00Z");
    expect(await aceitarOrcamento(cliente, sent.data.id, d("2026-12-20"), later)).toEqual({
      ok: false,
      error: "Este orçamento venceu. Peça um novo ao prestador.",
    });
    expect((await listOrcamentos(pedidoId, later))[0]!.situacao).toBe("expirado");
    // Prestador pode mandar um novo.
    expect(
      (
        await enviarOrcamento(
          pintor,
          pedidoId,
          { valorCentavos: 110000, datas: [d("2026-12-20")] },
          later,
        )
      ).ok,
    ).toBe(true);
  });

  it("recusa: negociação com o prestador acaba, pedido volta para a fila e ele não pega de novo", async () => {
    const sent = await enviarOrcamento(
      pintor,
      pedidoId,
      { valorCentavos: 100000, datas: [d("2026-12-01")] },
      NOW,
    );
    if (!sent.ok) throw new Error("setup");
    expect((await recusarOrcamento(pintor, sent.data.id)).ok).toBe(false);
    expect((await recusarOrcamento(cliente, sent.data.id, "Caro demais", NOW)).ok).toBe(true);
    const pedido = await getPrisma().pedidoOrcamento.findUniqueOrThrow({ where: { id: pedidoId } });
    expect(pedido).toMatchObject({ status: "aberto", prestadorId: null });
    expect((await listAvisos(pintor.id)).some((a) => a.tipo === "orcamento_recusado")).toBe(true);
    expect((await filaDoPrestador(pintor2))!.items.map((p) => p.id)).toEqual([pedidoId]);
    expect((await pegarPedido(pintor, pedidoId)).ok).toBe(false);
    expect((await pegarPedido(pintor2, pedidoId)).ok).toBe(true);
  });

  it("serviço: remarcar avisa o outro; prestador marca feito; cliente confirma; aviso de avaliação único; valor no painel", async () => {
    const sent = await enviarOrcamento(
      pintor,
      pedidoId,
      { valorCentavos: 250000, datas: [d("2026-12-01")] },
      NOW,
    );
    if (!sent.ok) throw new Error("setup");
    await aceitarOrcamento(cliente, sent.data.id, d("2026-12-01"), NOW);
    const negocio = (await getNegocio(pedidoId))!;

    expect((await remarcarServico(cliente, negocio.id, d("2026-12-10"), "Viagem", NOW)).ok).toBe(
      true,
    );
    expect((await listAvisos(pintor.id)).some((a) => a.tipo === "servico_alterado")).toBe(true);
    expect((await getNegocio(pedidoId))!.dataServico.toISOString()).toBe(
      d("2026-12-10").toISOString(),
    );
    expect((await remarcarServico(pintor2, negocio.id, d("2026-12-11"), undefined, NOW)).ok).toBe(
      false,
    );

    expect((await confirmarConclusao(cliente, negocio.id)).ok).toBe(false); // prestador ainda não marcou
    expect((await marcarServicoFeito(cliente, negocio.id)).ok).toBe(false);
    expect((await marcarServicoFeito(pintor, negocio.id)).ok).toBe(true);
    expect((await confirmarConclusao(cliente, negocio.id)).ok).toBe(true);
    expect(await status()).toBe("concluido");
    expect((await listAvisos(cliente.id)).filter((a) => a.tipo === "pedir_avaliacao")).toHaveLength(
      1,
    );
    expect((await confirmarConclusao(cliente, negocio.id)).ok).toBe(false);

    expect(await valorFechadoNoPeriodo(new Date("2026-01-01"), new Date("2030-01-01"))).toEqual({
      total: 2500,
      quantidade: 1,
    });
    const painel = await painelDonos(new Date("2026-01-01"), new Date("2030-01-01"));
    expect(painel.valorFechado).toBe(2500);
    expect(painel.comissaoEstimada).toBe(375);
  });

  it("cancelar o serviço fechado: pedido cancelado e o outro avisado", async () => {
    const sent = await enviarOrcamento(
      pintor,
      pedidoId,
      { valorCentavos: 100000, datas: [d("2026-12-01")] },
      NOW,
    );
    if (!sent.ok) throw new Error("setup");
    await aceitarOrcamento(cliente, sent.data.id, d("2026-12-01"), NOW);
    const negocio = (await getNegocio(pedidoId))!;
    expect((await cancelarServico(pintor, negocio.id, "Imprevisto")).ok).toBe(true);
    expect(await status()).toBe("cancelado");
    expect((await getNegocio(pedidoId))!.situacao).toBe("cancelado");
    expect((await listAvisos(cliente.id)).some((a) => a.tipo === "servico_alterado")).toBe(true);
    expect(
      (await valorFechadoNoPeriodo(new Date("2026-01-01"), new Date("2030-01-01"))).total,
    ).toBe(0);
  });
  it("revisão: soltar encerra visita e orçamento do prestador que saiu; o novo não vê nada dele", async () => {
    await proporVisita(pintor, pedidoId, parseDateTimeLocal("2026-11-28T10:00"), NOW);
    const sent = await enviarOrcamento(
      pintor,
      pedidoId,
      { valorCentavos: 100000, datas: [d("2026-12-01")] },
      NOW,
    );
    if (!sent.ok) throw new Error("setup");
    const { soltarPedido } = await import("@/server/pedidos/fluxo");
    expect((await soltarPedido(pintor, pedidoId)).ok).toBe(true);
    expect(
      (await getPrisma().orcamento.findUniqueOrThrow({ where: { id: sent.data.id } })).situacao,
    ).toBe("substituido");
    expect(
      await getPrisma().visitaTecnica.count({
        where: { situacao: { in: ["proposta", "confirmada"] } },
      }),
    ).toBe(0);
    expect((await pegarPedido(pintor2, pedidoId)).ok).toBe(true);
    expect(
      await visitaAtiva(
        pedidoId,
        (await getPrisma().pedidoOrcamento.findUniqueOrThrow({ where: { id: pedidoId } }))
          .prestadorId,
      ),
    ).toBeNull();
    expect((await aceitarOrcamento(cliente, sent.data.id, d("2026-12-01"), NOW)).ok).toBe(false);
  });

  it("revisão: outro cliente não age no orçamento nem no serviço de um pedido que não é dele", async () => {
    const outro = await asUser(await createCliente("outro@exemplo.com", "Outro"));
    const sent = await enviarOrcamento(
      pintor,
      pedidoId,
      { valorCentavos: 100000, datas: [d("2026-12-01")] },
      NOW,
    );
    if (!sent.ok) throw new Error("setup");
    expect((await aceitarOrcamento(outro, sent.data.id, d("2026-12-01"), NOW)).ok).toBe(false);
    expect(
      (await contraproposta(outro, sent.data.id, { valorCentavos: 1, datas: [] }, NOW)).ok,
    ).toBe(false);
    expect((await recusarOrcamento(outro, sent.data.id, "x", NOW)).ok).toBe(false);
    await aceitarOrcamento(cliente, sent.data.id, d("2026-12-01"), NOW);
    const negocio = (await getNegocio(pedidoId))!;
    expect((await remarcarServico(outro, negocio.id, d("2026-12-05"), undefined, NOW)).ok).toBe(
      false,
    );
    expect((await cancelarServico(outro, negocio.id)).ok).toBe(false);
    expect((await confirmarConclusao(outro, negocio.id)).ok).toBe(false);
    expect((await remarcarServico(cliente, negocio.id, d("2030-01-01"), undefined, NOW)).ok).toBe(
      false,
    );
  });

  it("revisão: aceitar e recusar ao mesmo tempo, e aceitar duas vezes, dão um resultado só", async () => {
    const sent = await enviarOrcamento(
      pintor,
      pedidoId,
      { valorCentavos: 100000, datas: [d("2026-12-01")] },
      NOW,
    );
    if (!sent.ok) throw new Error("setup");
    const results = await Promise.all([
      aceitarOrcamento(cliente, sent.data.id, d("2026-12-01"), NOW),
      aceitarOrcamento(cliente, sent.data.id, d("2026-12-01"), NOW),
      recusarOrcamento(cliente, sent.data.id, "não", NOW),
    ]);
    expect(results.filter((r) => r.ok)).toHaveLength(1);
    expect(await getPrisma().negocio.count()).toBeLessThanOrEqual(1);
    const s = await status();
    expect(["fechado", "aberto"]).toContain(s);
  });

  it("revisão: soma do painel não estoura com valores altos; data inexistente é recusada", async () => {
    const sent = await enviarOrcamento(
      pintor,
      pedidoId,
      { valorCentavos: 900_000_000, datas: [d("2026-12-01")] },
      NOW,
    );
    if (!sent.ok) throw new Error("setup");
    await aceitarOrcamento(cliente, sent.data.id, d("2026-12-01"), NOW);
    await getPrisma().negocio.create({
      data: {
        pedidoId: await createPedido(cliente.id, {
          subsegmentoId: m.pintura.id,
          cidadeId: m.sp.id,
          bairro: "Moema",
          descricao: "Outro serviço de pintura.",
          prazo: "urgente",
        }).then((r) => (r.ok ? r.data.id : 0)),
        orcamentoId: (
          await getPrisma().orcamento.create({
            data: {
              pedidoId,
              prestadorId: m.prestador.id,
              valorCentavos: 900_000_000,
              datas: [],
              validoAte: NOW,
              situacao: "aceito",
            },
          })
        ).id,
        prestadorId: m.prestador.id,
        valorCentavos: 900_000_000,
        dataServico: NOW,
      },
    });
    expect(
      (await valorFechadoNoPeriodo(new Date("2020-01-01"), new Date("2035-01-01"))).total,
    ).toBe(18_000_000);
    expect(parseDateOnly("2026-02-31")).toBeNull();
  });

  describe("plano de pagamento", () => {
    const parcelasDoNegocio = async () =>
      getPrisma().negocioParcela.findMany({
        where: { negocio: { pedidoId } },
        orderBy: { ordem: "asc" },
      });

    it("grava o plano no envio (só o prestador do pedido) e recusa soma errada", async () => {
      const plano = planoEntradaERestante(200000, 60000);
      const base = { valorCentavos: 200000, datas: [d("2026-12-01")] };
      expect((await enviarOrcamento(cliente, pedidoId, { ...base, plano }, NOW)).ok).toBe(false);
      expect((await enviarOrcamento(pintor2, pedidoId, { ...base, plano }, NOW)).ok).toBe(false);
      expect(await getPrisma().planoParcela.count()).toBe(0);

      const errada = await enviarOrcamento(
        pintor,
        pedidoId,
        { ...base, plano: planoEntradaERestante(150000, 60000) },
        NOW,
      );
      expect(errada).toEqual({
        ok: false,
        error: "A soma das parcelas precisa ser igual ao valor do orçamento.",
      });
      expect(await getPrisma().orcamento.count()).toBe(0);

      const sent = await enviarOrcamento(pintor, pedidoId, { ...base, plano }, NOW);
      if (!sent.ok) throw new Error(sent.error);
      const gravado = await getPrisma().planoParcela.findMany({
        where: { orcamentoId: sent.data.id },
        orderBy: { ordem: "asc" },
      });
      expect(gravado.map((p) => [p.ordem, p.tipo, p.valorCentavos])).toEqual([
        [1, "entrada", 60000],
        [2, "conclusao", 140000],
      ]);
      const listado = (await listOrcamentos(pedidoId, NOW))[0]!;
      expect(listado.plano).toHaveLength(2);
    });

    it("o banco recusa parcela sem dono, com valor zero ou data fora das intermediárias", async () => {
      const prisma = getPrisma();
      await expect(
        prisma.planoParcela.create({ data: { ordem: 1, tipo: "conclusao", valorCentavos: 100 } }),
      ).rejects.toThrow();
      const o = await prisma.orcamento.create({
        data: {
          pedidoId,
          prestadorId: m.prestador.id,
          valorCentavos: 100,
          datas: [],
          validoAte: NOW,
        },
      });
      await expect(
        prisma.planoParcela.create({
          data: { orcamentoId: o.id, ordem: 1, tipo: "conclusao", valorCentavos: 0 },
        }),
      ).rejects.toThrow();
      await expect(
        prisma.planoParcela.create({
          data: { orcamentoId: o.id, ordem: 1, tipo: "conclusao", valorCentavos: 10, venceEm: NOW },
        }),
      ).rejects.toThrow();
    });

    it("fechar copia o plano para o negócio: entrada liberada, resto previsto, e não muda mais", async () => {
      const plano = planoEntradaEParcelas(300000, 90000, 1, d("2026-12-20"));
      const sent = await enviarOrcamento(
        pintor,
        pedidoId,
        { valorCentavos: 300000, datas: [d("2026-12-01"), d("2026-12-03")], plano },
        NOW,
      );
      if (!sent.ok) throw new Error(sent.error);
      await getPrisma().segmento.update({
        where: { id: m.pintura.segmentoId },
        data: { exigeAprovacaoEtapa: true },
      });
      expect((await aceitarOrcamento(cliente, sent.data.id, d("2026-12-03"), NOW)).ok).toBe(true);
      const parcelas = await parcelasDoNegocio();
      expect(parcelas.map((p) => [p.tipo, p.valorCentavos, p.status])).toEqual([
        ["entrada", 90000, "liberada"],
        ["intermediaria", 105000, "prevista"],
        ["conclusao", 105000, "prevista"],
      ]);
      expect(parcelas.reduce((soma, p) => soma + p.valorCentavos, 0)).toBe(300000);
      const historico = await getPrisma().parcelaHistorico.findMany({
        where: { parcelaId: parcelas[0]!.id },
      });
      expect(historico).toHaveLength(1);
      expect(historico[0]).toMatchObject({ de: null, para: "liberada", autorId: cliente.id });
      // O negócio guarda a escolha dos donos do momento do fechamento.
      expect((await getNegocio(pedidoId))!.exigeAprovacaoEtapa).toBe(true);
      await getPrisma().segmento.update({
        where: { id: m.pintura.segmentoId },
        data: { exigeAprovacaoEtapa: false },
      });
      expect((await getNegocio(pedidoId))!.exigeAprovacaoEtapa).toBe(true);

      // Remarcar o serviço ou mexer no orçamento original não muda as parcelas.
      const antes = JSON.stringify(parcelas);
      const negocio = (await getNegocio(pedidoId))!;
      expect((await remarcarServico(cliente, negocio.id, d("2026-12-10"), "Viagem", NOW)).ok).toBe(
        true,
      );
      expect(
        (
          await enviarOrcamento(
            pintor,
            pedidoId,
            {
              valorCentavos: 1000,
              datas: [d("2026-12-05")],
              plano: planoEntradaERestante(1000, 100),
            },
            NOW,
          )
        ).ok,
      ).toBe(false);
      expect(JSON.stringify(await parcelasDoNegocio())).toBe(antes);
    });

    it("orçamento antigo sem plano fecha como à vista na conclusão", async () => {
      const sent = await enviarOrcamento(
        pintor,
        pedidoId,
        { valorCentavos: 80000, datas: [d("2026-12-01")] },
        NOW,
      );
      if (!sent.ok) throw new Error(sent.error);
      expect(await getPrisma().planoParcela.count()).toBe(0);
      expect((await aceitarOrcamento(cliente, sent.data.id, d("2026-12-01"), NOW)).ok).toBe(true);
      const parcelas = await parcelasDoNegocio();
      expect(parcelas.map((p) => [p.tipo, p.valorCentavos, p.status])).toEqual([
        ["conclusao", 80000, "prevista"],
      ]);
    });

    it("contraproposta com plano novo: aceita fecha com o plano do cliente; plano errado é recusado", async () => {
      const sent = await enviarOrcamento(
        pintor,
        pedidoId,
        {
          valorCentavos: 200000,
          datas: [d("2026-12-01")],
          plano: planoEntradaERestante(200000, 100000),
        },
        NOW,
      );
      if (!sent.ok) throw new Error(sent.error);
      expect(
        (
          await contraproposta(
            cliente,
            sent.data.id,
            { valorCentavos: null, datas: [], plano: planoEntradaERestante(150000, 50000) },
            NOW,
          )
        ).ok,
      ).toBe(false); // soma não bate com o valor do orçamento
      expect(
        (
          await contraproposta(
            cliente,
            sent.data.id,
            { valorCentavos: null, datas: [], plano: planoEntradaERestante(200000, 20000) },
            NOW,
          )
        ).ok,
      ).toBe(true);
      const rodada = (await listOrcamentos(pedidoId, NOW))[0]!.rodadas[0]!;
      expect(rodada.plano.map((p) => p.valorCentavos)).toEqual([20000, 180000]);
      expect(
        (await responderContraproposta(pintor2, rodada.id, true, d("2026-12-01"), NOW)).ok,
      ).toBe(false);
      expect(
        (await responderContraproposta(pintor, rodada.id, true, d("2026-12-01"), NOW)).ok,
      ).toBe(true);
      const parcelas = await parcelasDoNegocio();
      expect(parcelas.map((p) => [p.tipo, p.valorCentavos])).toEqual([
        ["entrada", 20000],
        ["conclusao", 180000],
      ]);
    });

    it("contraproposta com outro valor e sem plano: vale à vista na conclusão", async () => {
      const sent = await enviarOrcamento(
        pintor,
        pedidoId,
        {
          valorCentavos: 200000,
          datas: [d("2026-12-01")],
          plano: planoEntradaERestante(200000, 100000),
        },
        NOW,
      );
      if (!sent.ok) throw new Error(sent.error);
      await contraproposta(cliente, sent.data.id, { valorCentavos: 150000, datas: [] }, NOW);
      const rodada = (await listOrcamentos(pedidoId, NOW))[0]!.rodadas[0]!;
      expect(
        (await responderContraproposta(pintor, rodada.id, true, d("2026-12-01"), NOW)).ok,
      ).toBe(true);
      expect((await parcelasDoNegocio()).map((p) => [p.tipo, p.valorCentavos])).toEqual([
        ["conclusao", 150000],
      ]);
    });
  });
});
