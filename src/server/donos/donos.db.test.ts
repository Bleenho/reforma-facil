import { beforeEach, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db/prisma";
import { pegarPedido } from "@/server/pedidos/fluxo";
import { createPedido } from "@/server/pedidos/pedidos";
import type { SessionUser } from "@/server/auth/session";
import { resetDatabase } from "@/test/db";
import { createCliente, setupMarketplace } from "@/test/fixtures";
import { comissaoPercentual, painelDonos, parsePeriodo } from "./painel";
import {
  contagemPorStatus,
  detalheParaDonos,
  listPedidosDonos,
  parseFiltros,
  pedidosDoPrestador,
} from "./pedidos";

describe("donos acompanham os pedidos", () => {
  let m: Awaited<ReturnType<typeof setupMarketplace>>;
  let cliente: string;
  let ids: { sp: number; campinas: number; eletrica: number; pego: number };

  const novo = async (o: Partial<{ subsegmentoId: number; cidadeId: number }> = {}) => {
    const r = await createPedido(cliente, {
      subsegmentoId: m.pintura.id,
      cidadeId: m.sp.id,
      bairro: "Moema",
      descricao: "Pintar a sala inteira, por favor.",
      prazo: "urgente",
      ...o,
    });
    if (!r.ok) throw new Error(r.error);
    return r.data.id;
  };

  beforeEach(async () => {
    await resetDatabase();
    m = await setupMarketplace();
    cliente = await createCliente();
    ids = {
      sp: await novo(),
      campinas: await novo({ cidadeId: m.campinas.id }),
      eletrica: await novo({ subsegmentoId: m.eletrica.id }),
      pego: await novo(),
    };
    const u = await getPrisma().user.findUniqueOrThrow({ where: { id: m.prestadorUserId } });
    const pintor: SessionUser = {
      id: u.id,
      name: u.name,
      email: u.email,
      role: "prestador",
      mustChangePassword: false,
    };
    expect((await pegarPedido(pintor, ids.pego)).ok).toBe(true);
    await getPrisma().pedidoOrcamento.update({
      where: { id: ids.campinas },
      data: { createdAt: new Date("2026-01-10T12:00:00Z") },
    });
  });

  it("lista todos (inclusive os abertos que ninguém pegou), mais novo primeiro", async () => {
    const all = await listPedidosDonos({});
    expect(all.total).toBe(4);
    expect(all.items[0]!.id).toBe(ids.pego);
    expect(all.items.find((p) => p.id === ids.sp)!.prestador).toBeNull();
  });

  it("filtra por status, prestador, cidade, subsegmento e período", async () => {
    const ids_ = async (f: Parameters<typeof listPedidosDonos>[0]) =>
      (await listPedidosDonos(f)).items.map((p) => p.id).sort();
    expect(await ids_({ status: "pego" })).toEqual([ids.pego]);
    expect(await ids_({ prestadorId: m.prestador.id })).toEqual([ids.pego]);
    expect(await ids_({ prestadorId: "nenhum" })).toEqual(
      [ids.sp, ids.campinas, ids.eletrica].sort(),
    );
    expect(await ids_({ cidadeId: m.campinas.id })).toEqual([ids.campinas]);
    expect(await ids_({ subsegmentoId: m.eletrica.id })).toEqual([ids.eletrica]);
    expect(await ids_({ de: new Date("2026-01-01"), ate: new Date("2026-01-31") })).toEqual([
      ids.campinas,
    ]);
  });

  it("lê filtros da URL ignorando valores inválidos", () => {
    expect(
      parseFiltros({
        status: "pego",
        prestador: "nenhum",
        cidade: "3",
        de: "2026-01-01",
        pagina: "2",
      }),
    ).toMatchObject({
      status: "pego",
      prestadorId: "nenhum",
      cidadeId: 3,
      page: 2,
    });
    expect(
      parseFiltros({ status: "hackeado", cidade: "-1", de: "ontem", subsegmento: "abc" }),
    ).toEqual({
      status: undefined,
      prestadorId: undefined,
      cidadeId: undefined,
      subsegmentoId: undefined,
      de: undefined,
      ate: undefined,
      page: 1,
    });
  });

  it("detalhe dos donos traz contato do cliente e prestador", async () => {
    const d = await detalheParaDonos(ids.pego);
    expect(d!.cliente).toMatchObject({
      email: "cliente@exemplo.com",
      clientePerfil: { telefone: "5511912345678" },
    });
    expect(d!.prestador!.user.name).toBe("Pintor");
    expect((await pedidosDoPrestador(m.prestador.id)).map((p) => p.id)).toEqual([ids.pego]);
  });

  it("painel: contagem por status no período e comissão configurável", async () => {
    const counts = await contagemPorStatus();
    expect(counts).toMatchObject({ aberto: 3, pego: 1, fechado: 0, concluido: 0 });
    const jan = await contagemPorStatus(new Date("2026-01-01"), new Date("2026-01-31"));
    expect(jan.aberto).toBe(1);
    const painel = await painelDonos(new Date("2020-01-01"), new Date("2030-01-01"));
    expect(painel.counts.aberto).toBe(3);
    expect(comissaoPercentual()).toBe(0.15);
    const p = parsePeriodo({}, new Date("2026-11-26T15:00:00Z"));
    expect([p.deStr, p.ateStr]).toEqual(["2026-11-01", "2026-11-26"]);
    expect(
      parsePeriodo({ de: "2026-02-01", ate: "x" }, new Date("2026-11-26T15:00:00Z")).deStr,
    ).toBe("2026-02-01");
  });
});
