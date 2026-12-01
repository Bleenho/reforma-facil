import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => import("@/test/next-mocks").then((m) => m.headersMock));
vi.mock("@/server/auth/auth", () => import("@/test/next-mocks").then((m) => m.authMock));

import { getPrisma } from "@/lib/db/prisma";
import { addFotoPedido, createPedido } from "@/server/pedidos/pedidos";
import { MemoryStorage, setStorageForTests } from "@/server/storage/storage";
import { createPasswordUser, resetDatabase } from "@/test/db";
import { createCliente, sampleJpeg, setupMarketplace } from "@/test/fixtures";
import { setSessionUser } from "@/test/session-state";
import { POST } from "../../pedidos/[id]/fotos/route";
import { GET } from "./route";

describe("rota das fotos: confere quem pede", () => {
  let fotoId: number;
  let pedidoId: number;
  let ids: Record<string, string>;

  beforeEach(async () => {
    await resetDatabase();
    setStorageForTests(new MemoryStorage());
    const m = await setupMarketplace();
    const cliente = await createCliente();
    const pedido = await createPedido(cliente, {
      subsegmentoId: m.pintura.id,
      cidadeId: m.sp.id,
      bairro: "Moema",
      descricao: "Pintar a sala inteira, por favor.",
      prazo: "urgente",
    });
    if (!pedido.ok) throw new Error("setup");
    pedidoId = pedido.data.id;
    const foto = await addFotoPedido(cliente, pedidoId, await sampleJpeg(300, 300));
    if (!foto.ok) throw new Error("setup");
    fotoId = foto.data.id;

    // Prestador de outra cidade (não atende este pedido)
    const longe = await createPasswordUser({
      email: "longe@exemplo.com",
      password: "senha-certa-123",
      role: "prestador",
    });
    await getPrisma().prestador.create({
      data: {
        userId: longe,
        telefone: "5519987654321",
        documento: "52998224725",
        subsegmentos: { create: [{ subsegmentoId: m.pintura.id }] },
        cidades: { create: [{ cidadeId: m.campinas.id }] },
      },
    });
    ids = {
      cliente,
      outroCliente: await createCliente("outro@exemplo.com"),
      dono: await createPasswordUser({ email: "dono@exemplo.com", password: "senha-certa-123" }),
      prestadorQueAtende: m.prestadorUserId,
      prestadorDeLonge: longe,
    };
  });

  const get = () =>
    GET(new Request(`http://localhost/api/fotos/${fotoId}`), {
      params: Promise.resolve({ id: String(fotoId) }),
    });

  it("sem login: 401", async () => {
    setSessionUser(null);
    expect((await get()).status).toBe(401);
  });

  it.each([
    ["cliente do pedido", "cliente", 200],
    ["dono", "dono", 200],
    ["prestador do subsegmento e da cidade", "prestadorQueAtende", 200],
    ["outro cliente", "outroCliente", 404],
    ["prestador de outra cidade", "prestadorDeLonge", 404],
  ])("%s: %s", async (_label, who, status) => {
    setSessionUser(ids[who]!);
    const res = await get();
    expect(res.status).toBe(status);
    if (status === 200) {
      expect(res.headers.get("content-type")).toBe("image/jpeg");
      expect(res.headers.get("cache-control")).toContain("no-store");
    }
  });

  it("depois que outro prestador pega o pedido, quem não pegou deixa de ver", async () => {
    const outro = await createPasswordUser({
      email: "outro-pintor@exemplo.com",
      password: "senha-certa-123",
      role: "prestador",
    });
    const p = await getPrisma().prestador.create({
      data: { userId: outro, telefone: "5511911112222", documento: "52998224725" },
    });
    await getPrisma().pedidoOrcamento.update({
      where: { id: pedidoId },
      data: { prestadorId: p.id, status: "pego" },
    });
    setSessionUser(ids.prestadorQueAtende!);
    expect((await get()).status).toBe(404);
    setSessionUser(outro);
    expect((await get()).status).toBe(200);
  });

  it("envio de foto: só o cliente do pedido", async () => {
    const send = async (withLength = true) => {
      const form = new FormData();
      form.set(
        "foto",
        new File([new Uint8Array(await sampleJpeg(100, 100))], "a.jpg", { type: "image/jpeg" }),
      );
      const encoded = new Response(form);
      const bytes = new Uint8Array(await encoded.arrayBuffer());
      const headers: Record<string, string> = {
        "content-type": encoded.headers.get("content-type")!,
      };
      if (withLength) headers["content-length"] = String(bytes.byteLength);
      return POST(
        new Request(`http://localhost/api/pedidos/${pedidoId}/fotos`, {
          method: "POST",
          body: bytes,
          headers,
        }),
        { params: Promise.resolve({ id: String(pedidoId) }) },
      );
    };
    setSessionUser(null);
    expect((await send()).status).toBe(401);
    setSessionUser(ids.dono!);
    expect((await send()).status).toBe(403);
    setSessionUser(ids.outroCliente!);
    expect((await send()).status).toBe(404);
    setSessionUser(ids.cliente!);
    expect((await send(false)).status).toBe(411);
    expect((await send()).status).toBe(201);
  });

  it("dono com troca de senha pendente não vê fotos", async () => {
    await getPrisma().user.update({ where: { id: ids.dono! }, data: { mustChangePassword: true } });
    setSessionUser(ids.dono!);
    expect((await get()).status).toBe(403);
  });
});
