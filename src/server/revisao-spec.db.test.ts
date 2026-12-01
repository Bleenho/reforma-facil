import { beforeEach, describe, expect, it } from "vitest";
import { FakeEmailSender, setEmailSenderForTests } from "@/lib/email";
import { getPrisma } from "@/lib/db/prisma";
import { parseDateOnly, parseDateTimeLocal } from "@/lib/dates";
import { listAvisos } from "@/server/avisos/avisos";
import { resumoPrestador } from "@/server/avaliacoes/avaliacoes";
import type { SessionUser } from "@/server/auth/session";
import { getNegocio } from "@/server/orcamento/negocio";
import { aceitarOrcamento, enviarOrcamento } from "@/server/orcamento/orcamentos";
import {
  cancelarVisita,
  proporVisita,
  responderVisita,
  visitaAtiva,
} from "@/server/orcamento/visitas";
import { cancelarPedidoPelaEquipe, pegarPedido } from "@/server/pedidos/fluxo";
import { addFotoConclusao, createPedido } from "@/server/pedidos/pedidos";
import { canViewPedido } from "@/server/pedidos/acesso";
import { MemoryStorage, setStorageForTests } from "@/server/storage/storage";
import { sampleJpeg } from "@/test/fixtures";
import { R2Storage } from "@/server/storage/storage";
import { createPasswordUser, resetDatabase } from "@/test/db";
import { createCliente, setupMarketplace } from "@/test/fixtures";

const NOW = new Date("2026-11-26T15:00:00Z");
const d = (s: string) => parseDateOnly(s)!;
const asUser = async (id: string): Promise<SessionUser> => {
  const u = await getPrisma().user.findUniqueOrThrow({ where: { id } });
  return { id: u.id, name: u.name, email: u.email, role: u.role, mustChangePassword: false };
};

describe("pontos da revisão da spec", () => {
  let m: Awaited<ReturnType<typeof setupMarketplace>>;
  let cliente: SessionUser;
  let pintor: SessionUser;
  let dono: SessionUser;
  let mail: FakeEmailSender;
  let pedidoId: number;

  beforeEach(async () => {
    await resetDatabase();
    mail = new FakeEmailSender();
    setEmailSenderForTests(mail);
    m = await setupMarketplace();
    cliente = await asUser(await createCliente());
    pintor = await asUser(m.prestadorUserId);
    dono = await asUser(
      await createPasswordUser({ email: "dono@exemplo.com", password: "senha-certa-123" }),
    );
    const r = await createPedido(cliente.id, {
      subsegmentoId: m.pintura.id,
      cidadeId: m.sp.id,
      bairro: "Moema",
      descricao: "Pintar a sala inteira, por favor.",
      prazo: "urgente",
    });
    if (!r.ok) throw new Error(r.error);
    pedidoId = r.data.id;
    await pegarPedido(pintor, pedidoId);
    mail.clear();
  });

  it("6.6/8.6: cada evento da visita vira aviso no app; o e-mail repetido em 10 min é segurado", async () => {
    await proporVisita(pintor, pedidoId, parseDateTimeLocal("2026-11-28T10:00"), NOW);
    const v = (await visitaAtiva(pedidoId, m.prestador.id))!;
    await responderVisita(cliente, v.id, true);
    // Remarcar a visita já confirmada: volta para "pego" até a nova confirmação.
    await proporVisita(cliente, pedidoId, parseDateTimeLocal("2026-11-29T15:00"), NOW);
    expect(
      (await getPrisma().pedidoOrcamento.findUniqueOrThrow({ where: { id: pedidoId } })).status,
    ).toBe("pego");
    const nova = (await visitaAtiva(pedidoId, m.prestador.id))!;
    expect(nova.propostaPorId).toBe(cliente.id);
    await cancelarVisita(pintor, nova.id);

    const doCliente = (await listAvisos(cliente.id)).filter((a) => a.tipo === "visita");
    const doPintor = (await listAvisos(pintor.id)).filter((a) => a.tipo === "visita");
    expect(doCliente.length).toBe(2); // proposta + cancelamento
    expect(doPintor.length).toBe(2); // confirmação + nova data
    expect(doCliente.map((a) => a.texto).join(" ")).toContain("cancelou a visita");
    expect(mail.sent.filter((e) => e.to === "cliente@exemplo.com")).toHaveLength(1);
    expect(mail.sent.filter((e) => e.to === "pintor@exemplo.com")).toHaveLength(1);
  });

  it("8.5: validade vale até o último instante do dia; no dia seguinte já não aceita", async () => {
    const sent = await enviarOrcamento(
      pintor,
      pedidoId,
      { valorCentavos: 100000, datas: [d("2026-12-20")], validadeDias: 1 },
      NOW,
    );
    if (!sent.ok) throw new Error("setup");
    const orc = await getPrisma().orcamento.findUniqueOrThrow({ where: { id: sent.data.id } });
    expect(orc.validoAte.toISOString()).toBe("2026-11-28T02:59:59.999Z"); // 27/11 23:59:59.999 em Brasília
    const virada = new Date(orc.validoAte.getTime() + 1);
    expect(await aceitarOrcamento(cliente, sent.data.id, d("2026-12-20"), virada)).toEqual({
      ok: false,
      error: "Este orçamento venceu. Peça um novo ao prestador.",
    });
  });

  it("9.1: os dois lados recebem o aviso do negócio fechado", async () => {
    const sent = await enviarOrcamento(
      pintor,
      pedidoId,
      { valorCentavos: 100000, datas: [d("2026-12-20")] },
      NOW,
    );
    if (!sent.ok) throw new Error("setup");
    await aceitarOrcamento(cliente, sent.data.id, d("2026-12-20"), NOW);
    expect((await listAvisos(cliente.id)).some((a) => a.tipo === "negocio_fechado")).toBe(true);
    expect((await listAvisos(pintor.id)).some((a) => a.tipo === "negocio_fechado")).toBe(true);
  });

  it("6.1: a equipe cancela com motivo (inclusive negócio fechado); cliente e prestador não usam isso", async () => {
    const sent = await enviarOrcamento(
      pintor,
      pedidoId,
      { valorCentavos: 100000, datas: [d("2026-12-20")] },
      NOW,
    );
    if (!sent.ok) throw new Error("setup");
    await aceitarOrcamento(cliente, sent.data.id, d("2026-12-20"), NOW);
    expect((await cancelarPedidoPelaEquipe(cliente, pedidoId, "teste")).ok).toBe(false);
    expect((await cancelarPedidoPelaEquipe(pintor, pedidoId, "teste")).ok).toBe(false);
    expect((await cancelarPedidoPelaEquipe(dono, pedidoId, "")).ok).toBe(false);
    expect((await cancelarPedidoPelaEquipe(dono, pedidoId, "Pedido duplicado")).ok).toBe(true);
    expect(
      (await getPrisma().pedidoOrcamento.findUniqueOrThrow({ where: { id: pedidoId } })).status,
    ).toBe("cancelado");
    expect((await getNegocio(pedidoId))!.situacao).toBe("cancelado");
    expect((await listAvisos(cliente.id)).some((a) => a.texto.includes("Pedido duplicado"))).toBe(
      true,
    );
    expect((await listAvisos(pintor.id)).some((a) => a.texto.includes("Pedido duplicado"))).toBe(
      true,
    );
    expect((await cancelarPedidoPelaEquipe(dono, pedidoId, "de novo")).ok).toBe(false);
  });

  it("10.3: comentários paginados (10 por página), do mais recente", async () => {
    const prisma = getPrisma();
    for (let i = 0; i < 12; i++) {
      const p = await prisma.pedidoOrcamento.create({
        data: {
          clienteId: cliente.id,
          subsegmentoId: m.pintura.id,
          cidadeId: m.sp.id,
          bairro: "Moema",
          descricao: "Serviço de teste",
          prazo: "urgente",
          status: "concluido",
          prestadorId: m.prestador.id,
        },
      });
      const o = await prisma.orcamento.create({
        data: {
          pedidoId: p.id,
          prestadorId: m.prestador.id,
          valorCentavos: 1000,
          datas: [],
          validoAte: NOW,
          situacao: "aceito",
        },
      });
      const n = await prisma.negocio.create({
        data: {
          pedidoId: p.id,
          orcamentoId: o.id,
          prestadorId: m.prestador.id,
          valorCentavos: 1000,
          dataServico: NOW,
          situacao: "concluido",
        },
      });
      await prisma.avaliacao.create({
        data: {
          negocioId: n.id,
          prestadorId: m.prestador.id,
          clienteId: cliente.id,
          nota: (i % 5) + 1,
          comentario: `c${i}`,
          createdAt: new Date(NOW.getTime() + i * 1000),
        },
      });
    }
    const p1 = await resumoPrestador(m.prestador.id, 1);
    const p2 = await resumoPrestador(m.prestador.id, 2);
    expect(p1).toMatchObject({ total: 12, pages: 2 });
    expect(p1.items).toHaveLength(10);
    expect(p1.items[0]!.comentario).toBe("c11");
    expect(p2.items.map((i) => i.comentario)).toEqual(["c1", "c0"]);
  });

  it("6.3: URL assinada do R2 vale 60 segundos e não é pública", async () => {
    const r2 = new R2Storage("bucket-privado", {
      endpoint: "https://conta-teste.r2.cloudflarestorage.com",
      accessKeyId: "chave-de-teste",
      secretAccessKey: "segredo-de-teste",
    });
    const url = new URL(await r2.signedUrl("pedidos/1/foto.jpg", 60));
    expect(url.pathname).toBe("/bucket-privado/pedidos/1/foto.jpg");
    expect(url.searchParams.get("X-Amz-Expires")).toBe("60");
    expect(url.searchParams.get("X-Amz-Signature")).toBeTruthy();
    expect(url.toString()).not.toContain("segredo-de-teste");
  });
  it("9.3: prestador do pedido envia fotos do serviço feito só com o serviço agendado", async () => {
    setStorageForTests(new MemoryStorage());
    const foto = await sampleJpeg(300, 300);
    expect((await addFotoConclusao(pintor.id, pedidoId, foto)).ok).toBe(false); // ainda não fechado
    const sent = await enviarOrcamento(
      pintor,
      pedidoId,
      { valorCentavos: 100000, datas: [d("2026-12-20")] },
      NOW,
    );
    if (!sent.ok) throw new Error("setup");
    await aceitarOrcamento(cliente, sent.data.id, d("2026-12-20"), NOW);
    expect((await addFotoConclusao(cliente.id, pedidoId, foto)).ok).toBe(false);
    const r = await addFotoConclusao(pintor.id, pedidoId, foto);
    expect(r.ok).toBe(true);
    const salva = await getPrisma().pedidoFoto.findFirstOrThrow({
      where: { pedidoId, etapa: "conclusao" },
    });
    expect(salva.chave.startsWith(`pedidos/${pedidoId}/conclusao-`)).toBe(true);
    expect(await canViewPedido(cliente, pedidoId)).toBe(true);
    expect(await canViewPedido(dono, pedidoId)).toBe(true);
  });
});
