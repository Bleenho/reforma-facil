import { beforeEach, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db/prisma";
import { MemoryStorage, setStorageForTests } from "@/server/storage/storage";
import { resetDatabase } from "@/test/db";
import { sampleJpeg } from "@/test/fixtures";
import {
  addFotoRascunho,
  createRascunho,
  deleteFotoRascunho,
  findRascunho,
  getFotoRascunho,
  limparRascunhosVencidos,
  MAX_FOTOS_RASCUNHO,
  rascunhoSetCookie,
  rascunhoTokenFromCookieHeader,
} from "./rascunhos";

describe("rascunho do pedido (fotos temporárias)", () => {
  let storage: MemoryStorage;
  beforeEach(async () => {
    await resetDatabase();
    storage = new MemoryStorage();
    setStorageForTests(storage);
  });

  it("só o hash do token fica no banco e o rascunho vence em 24 horas", async () => {
    const t0 = new Date("2026-12-12T10:00:00Z");
    const r = await createRascunho(t0);
    const stored = await getPrisma().rascunhoPedido.findUniqueOrThrow({ where: { id: r.id } });
    expect(stored.tokenHash).not.toBe(r.token);
    expect(JSON.stringify(stored)).not.toContain(r.token);
    expect(stored.expiresAt.toISOString()).toBe("2026-12-13T10:00:00.000Z");
    expect(await findRascunho(r.token, new Date("2026-12-13T09:00:00Z"))).not.toBeNull();
    expect(await findRascunho(r.token, new Date("2026-12-13T10:00:01Z"))).toBeNull();
    expect(await findRascunho("outro-token")).toBeNull();
    expect(await findRascunho(null)).toBeNull();
  });

  it("lê o token do cookie e monta um cookie httpOnly, Lax e Secure em produção", () => {
    expect(rascunhoTokenFromCookieHeader("a=1; rascunho_pedido=abc; b=2")).toBe("abc");
    expect(rascunhoTokenFromCookieHeader("a=1")).toBeNull();
    expect(rascunhoTokenFromCookieHeader(null)).toBeNull();
    const cookie = rascunhoSetCookie("abc", new Date(Date.now() + 3600_000), true);
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Lax/);
    expect(cookie).toMatch(/Secure/);
    expect(rascunhoSetCookie("abc", new Date(Date.now() + 3600_000), false)).not.toMatch(/Secure/);
  });

  it("foto: reduzida, só pela chave, e recusa arquivo que não é imagem", async () => {
    const r = await createRascunho();
    const ok = await addFotoRascunho(r.id, await sampleJpeg());
    if (!ok.ok) throw new Error(ok.error);
    const foto = await getPrisma().rascunhoFoto.findUniqueOrThrow({ where: { id: ok.data.id } });
    expect(foto.chave).toMatch(new RegExp(`^rascunhos/${r.id}/[0-9a-f-]+\\.jpg$`));
    expect(storage.objects.has(foto.chave)).toBe(true);
    expect((await addFotoRascunho(r.id, Buffer.from("%PDF-1.4 não é foto"))).ok).toBe(false);
    expect(await getPrisma().rascunhoFoto.count()).toBe(1);
  });

  it("recusa a sétima foto, mesmo com envios em paralelo", async () => {
    const r = await createRascunho();
    const small = await sampleJpeg(200, 200);
    const results = await Promise.all(
      Array.from({ length: MAX_FOTOS_RASCUNHO + 2 }, () => addFotoRascunho(r.id, small)),
    );
    expect(results.filter((x) => x.ok)).toHaveLength(MAX_FOTOS_RASCUNHO);
    expect(await getPrisma().rascunhoFoto.count()).toBe(MAX_FOTOS_RASCUNHO);
    expect(storage.objects.size).toBe(MAX_FOTOS_RASCUNHO);
  });

  it("foto de outro rascunho não é achada nem apagada", async () => {
    const a = await createRascunho();
    const b = await createRascunho();
    const foto = await addFotoRascunho(a.id, await sampleJpeg(200, 200));
    if (!foto.ok) throw new Error(foto.error);
    expect(await getFotoRascunho(b.id, foto.data.id)).toBeNull();
    expect(await deleteFotoRascunho(b.id, foto.data.id)).toBe(false);
    expect(await deleteFotoRascunho(a.id, foto.data.id)).toBe(true);
    expect(await getPrisma().rascunhoFoto.count()).toBe(0);
  });

  it("a limpeza diária apaga rascunhos vencidos e os objetos, e mantém os vigentes", async () => {
    const velho = await createRascunho(new Date("2026-12-01T10:00:00Z"));
    const novo = await createRascunho();
    const fVelho = await addFotoRascunho(velho.id, await sampleJpeg(200, 200));
    const fNovo = await addFotoRascunho(novo.id, await sampleJpeg(200, 200));
    if (!fVelho.ok || !fNovo.ok) throw new Error("setup");
    expect(storage.objects.size).toBe(2);
    expect(await limparRascunhosVencidos()).toBe(1);
    expect(await getPrisma().rascunhoPedido.count()).toBe(1);
    expect(await getPrisma().rascunhoFoto.count()).toBe(1);
    expect(storage.objects.size).toBe(1);
  });
});
