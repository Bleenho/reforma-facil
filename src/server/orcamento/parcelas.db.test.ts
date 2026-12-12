import { beforeEach, describe, expect, it } from "vitest";
import { FakeEmailSender, setEmailSenderForTests } from "@/lib/email";
import { getPrisma } from "@/lib/db/prisma";
import { parseDateOnly } from "@/lib/dates";
import { listAvisos } from "@/server/avisos/avisos";
import type { SessionUser } from "@/server/auth/session";
import { pegarPedido } from "@/server/pedidos/fluxo";
import { createPedido } from "@/server/pedidos/pedidos";
import { createPasswordUser, resetDatabase } from "@/test/db";
import { createCliente, setupMarketplace } from "@/test/fixtures";
import { confirmarConclusao, marcarServicoFeito } from "./negocio";
import { aceitarOrcamento, enviarOrcamento } from "./orcamentos";
import {
  alertaParcelasEmAberto,
  liberarParcela,
  listParcelas,
  marcarParcelaPaga,
  mudarStatusParcela,
} from "./parcelas";
import { planoEntradaEParcelas } from "./plano";
import { aprovarEtapa, enviarEtapa } from "./etapas";

const NOW = new Date("2026-12-12T15:00:00Z");
const d = (s: string) => parseDateOnly(s)!;

const asUser = async (id: string): Promise<SessionUser> => {
  const u = await getPrisma().user.findUniqueOrThrow({ where: { id } });
  return { id: u.id, name: u.name, email: u.email, role: u.role, mustChangePassword: false };
};

describe("parcelas do negócio: status, papéis e histórico", () => {
  let m: Awaited<ReturnType<typeof setupMarketplace>>;
  let cliente: SessionUser;
  let outroCliente: SessionUser;
  let pintor: SessionUser;
  let pintor2: SessionUser;
  let dono: SessionUser;
  let pedidoId: number;
  let negocioId: number;
  let parcelas: { id: number; tipo: string }[];

  async function fechar(exigeAprovacao = false) {
    await getPrisma().segmento.update({
      where: { id: m.pintura.segmentoId },
      data: { exigeAprovacaoEtapa: exigeAprovacao },
    });
    const sent = await enviarOrcamento(
      pintor,
      pedidoId,
      {
        valorCentavos: 300000,
        datas: [d("2026-12-20")],
        plano: planoEntradaEParcelas(300000, 90000, 1, d("2027-01-10")),
      },
      NOW,
    );
    if (!sent.ok) throw new Error(sent.error);
    const done = await aceitarOrcamento(cliente, sent.data.id, d("2026-12-20"), NOW);
    if (!done.ok) throw new Error(done.error);
    const negocio = await getPrisma().negocio.findUniqueOrThrow({ where: { pedidoId } });
    negocioId = negocio.id;
    parcelas = await getPrisma().negocioParcela.findMany({
      where: { negocioId },
      orderBy: { ordem: "asc" },
      select: { id: true, tipo: true },
    });
  }

  beforeEach(async () => {
    await resetDatabase();
    setEmailSenderForTests(new FakeEmailSender());
    m = await setupMarketplace();
    cliente = await asUser(await createCliente());
    outroCliente = await asUser(await createCliente("outro@exemplo.com", "Outro"));
    pintor = await asUser(m.prestadorUserId);
    dono = await asUser(
      await createPasswordUser({ email: "dono@exemplo.com", password: "senha-certa-123" }),
    );
    const p2 = await createPasswordUser({
      email: "p2@exemplo.com",
      password: "senha-certa-123",
      role: "prestador",
    });
    await getPrisma().prestador.create({
      data: { userId: p2, telefone: "5511911112222", documento: "52998224725" },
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

  it("transições válidas: prevista → liberada → paga, com histórico de autor e data", async () => {
    await fechar();
    const meio = parcelas[1]!.id;
    expect((await marcarParcelaPaga(pintor, meio, NOW)).ok).toBe(false); // ainda prevista
    expect((await liberarParcela(pintor, meio, NOW)).ok).toBe(true);
    expect((await liberarParcela(pintor, meio, NOW)).ok).toBe(false); // já liberada
    expect((await marcarParcelaPaga(pintor, meio, NOW)).ok).toBe(true);
    expect((await marcarParcelaPaga(pintor, meio, NOW)).ok).toBe(false); // já paga
    expect((await liberarParcela(pintor, meio, NOW)).ok).toBe(false); // nada volta atrás

    const parcela = await getPrisma().negocioParcela.findUniqueOrThrow({ where: { id: meio } });
    expect(parcela).toMatchObject({ status: "paga" });
    expect(parcela.liberadaEm?.toISOString()).toBe(NOW.toISOString());
    expect(parcela.pagaEm?.toISOString()).toBe(NOW.toISOString());
    const historico = await getPrisma().parcelaHistorico.findMany({
      where: { parcelaId: meio },
      orderBy: { id: "asc" },
    });
    expect(historico.map((h) => [h.de, h.para, h.autorId])).toEqual([
      ["prevista", "liberada", pintor.id],
      ["liberada", "paga", pintor.id],
    ]);
  });

  it("a função de transição recusa saltos e dois pedidos ao mesmo tempo", async () => {
    await fechar();
    const meio = parcelas[1]!.id;
    const prisma = getPrisma();
    expect(
      await prisma.$transaction((tx) =>
        mudarStatusParcela(tx, {
          parcelaId: meio,
          de: "prevista",
          para: "paga",
          autorId: pintor.id,
        }),
      ),
    ).toBe(false);
    const results = await Promise.all([
      prisma.$transaction((tx) =>
        mudarStatusParcela(tx, {
          parcelaId: meio,
          de: "prevista",
          para: "liberada",
          autorId: pintor.id,
        }),
      ),
      prisma.$transaction((tx) =>
        mudarStatusParcela(tx, {
          parcelaId: meio,
          de: "prevista",
          para: "liberada",
          autorId: pintor.id,
        }),
      ),
    ]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(await prisma.parcelaHistorico.count({ where: { parcelaId: meio } })).toBe(1);
  });

  it("só o prestador do pedido muda parcela: cliente, outro prestador e dono são recusados", async () => {
    await fechar();
    const meio = parcelas[1]!.id;
    for (const quem of [cliente, outroCliente, pintor2, dono]) {
      expect((await liberarParcela(quem, meio, NOW)).ok).toBe(false);
    }
    await liberarParcela(pintor, meio, NOW);
    for (const quem of [cliente, outroCliente, pintor2, dono]) {
      expect((await marcarParcelaPaga(quem, meio, NOW)).ok).toBe(false);
    }
    expect(
      (await getPrisma().negocioParcela.findUniqueOrThrow({ where: { id: meio } })).status,
    ).toBe("liberada");
  });

  it("cada perfil lê só o que é seu; donos leem tudo", async () => {
    await fechar();
    expect((await listParcelas(cliente, pedidoId))!.parcelas).toHaveLength(3);
    expect((await listParcelas(pintor, pedidoId))!.parcelas).toHaveLength(3);
    expect((await listParcelas(dono, pedidoId))!.parcelas).toHaveLength(3);
    expect(await listParcelas(outroCliente, pedidoId)).toBeNull();
    expect(await listParcelas(pintor2, pedidoId)).toBeNull();
  });

  it("negócio que exige aprovação: só libera depois da etapa aprovada pelo cliente", async () => {
    await fechar(true);
    const meio = parcelas[1]!.id;
    expect((await liberarParcela(pintor, meio, NOW)).ok).toBe(false);
    const etapa = await enviarEtapa(pintor, negocioId, {
      descricao: "Primeira demão",
      parcelaId: meio,
    });
    if (!etapa.ok) throw new Error(etapa.error);
    expect((await liberarParcela(pintor, meio, NOW)).ok).toBe(false); // enviada, ainda não aprovada
    expect((await aprovarEtapa(cliente, etapa.data.id, NOW)).ok).toBe(true);
    // A aprovação já liberou a parcela, com histórico do cliente.
    const historico = await getPrisma().parcelaHistorico.findMany({ where: { parcelaId: meio } });
    expect(historico.map((h) => [h.para, h.autorId])).toEqual([["liberada", cliente.id]]);
  });

  it("avisos vão só para quem participa do pedido", async () => {
    await fechar();
    const meio = parcelas[1]!.id;
    await liberarParcela(pintor, meio, NOW);
    await marcarParcelaPaga(pintor, meio, NOW);
    const tipos = (await listAvisos(cliente.id)).map((a) => a.tipo);
    expect(tipos).toEqual(expect.arrayContaining(["parcela_liberada", "parcela_paga"]));
    for (const outro of [outroCliente, pintor2, dono]) {
      expect(
        (await listAvisos(outro.id)).filter((a) => a.tipo.startsWith("parcela_")),
      ).toHaveLength(0);
    }
  });

  it("concluir com parcela em aberto passa e devolve o alerta; sem parcela aberta não alerta", async () => {
    await fechar();
    expect(await alertaParcelasEmAberto(negocioId)).toMatch(/Há 2 parcelas em aberto/);
    const feito = await marcarServicoFeito(pintor, negocioId);
    if (!feito.ok) throw new Error(feito.error);
    expect(feito.data.alerta).toMatch(/em aberto/);
    const concluido = await confirmarConclusao(cliente, negocioId);
    if (!concluido.ok) throw new Error(concluido.error);
    expect(concluido.data.alerta).toMatch(/em aberto/);
    expect(
      (await getPrisma().pedidoOrcamento.findUniqueOrThrow({ where: { id: pedidoId } })).status,
    ).toBe("concluido");
    // Pagar a entrada e a parcela do meio tira o alerta (a da conclusão não conta).
    for (const p of parcelas.filter((x) => x.tipo !== "conclusao")) {
      await getPrisma().negocioParcela.update({ where: { id: p.id }, data: { status: "paga" } });
    }
    expect(await alertaParcelasEmAberto(negocioId)).toBeNull();
  });
});
