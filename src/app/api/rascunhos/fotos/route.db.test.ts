import { beforeEach, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db/prisma";
import { MemoryStorage, setStorageForTests } from "@/server/storage/storage";
import { resetDatabase } from "@/test/db";
import { sampleJpeg } from "@/test/fixtures";
import { GET as getFoto, DELETE as deleteFoto } from "./[id]/route";
import { GET as listar, POST } from "./route";

function upload(file: Blob | string, cookie?: string, ip = "10.0.0.1") {
  const form = new FormData();
  form.set("foto", typeof file === "string" ? new Blob([file]) : file, "foto.jpg");
  const body = new Response(form);
  return body.arrayBuffer().then((buf) => {
    const headers: Record<string, string> = {
      "content-type": body.headers.get("content-type")!,
      "content-length": String(buf.byteLength),
      "x-real-ip": ip,
    };
    if (cookie) headers.cookie = cookie;
    return new Request("http://localhost/api/rascunhos/fotos", {
      method: "POST",
      headers,
      body: buf,
    });
  });
}

const cookieOf = (res: Response) => (res.headers.get("set-cookie") ?? "").split(";")[0]!;
const ctx = (id: number) => ({ params: Promise.resolve({ id: String(id) }) });
const withCookie = (cookie: string, init: RequestInit = {}) =>
  new Request("http://localhost/api/rascunhos/fotos", {
    ...init,
    headers: { cookie, "x-real-ip": "10.0.0.1" },
  });

describe("/api/rascunhos/fotos (sem sessão)", () => {
  beforeEach(async () => {
    await resetDatabase();
    setStorageForTests(new MemoryStorage());
  });

  it("aceita foto sem sessão, cria o rascunho e grava o cookie httpOnly", async () => {
    const jpeg = await sampleJpeg(400, 300);
    const res = await POST(await upload(new Blob([new Uint8Array(jpeg)], { type: "image/jpeg" })));
    expect(res.status).toBe(201);
    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).toMatch(/^rascunho_pedido=/);
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/SameSite=Lax/i);
    expect(await getPrisma().rascunhoFoto.count()).toBe(1);
    expect(JSON.stringify(await getPrisma().rascunhoPedido.findMany())).not.toContain(
      cookieOf(res).split("=")[1]!,
    );

    // Segunda foto com o cookie reaproveita o mesmo rascunho.
    const res2 = await POST(
      await upload(new Blob([new Uint8Array(jpeg)], { type: "image/jpeg" }), cookieOf(res)),
    );
    expect(res2.status).toBe(201);
    expect(res2.headers.get("set-cookie")).toBeNull();
    expect(await getPrisma().rascunhoPedido.count()).toBe(1);
    expect(await getPrisma().rascunhoFoto.count()).toBe(2);
  });

  it("recusa arquivo que não é imagem", async () => {
    const res = await POST(await upload("%PDF-1.4 isto não é uma foto"));
    expect(res.status).toBe(400);
    expect(await getPrisma().rascunhoFoto.count()).toBe(0);
  });

  it("recusa foto grande demais pelo tamanho declarado", async () => {
    const req = new Request("http://localhost/api/rascunhos/fotos", {
      method: "POST",
      headers: { "content-length": String(20 * 1024 * 1024), "x-real-ip": "10.0.0.1" },
      body: "x",
    });
    expect((await POST(req)).status).toBe(413);
  });

  it("recusa a sétima foto", async () => {
    const jpeg = new Blob([new Uint8Array(await sampleJpeg(200, 200))], { type: "image/jpeg" });
    const first = await POST(await upload(jpeg));
    const cookie = cookieOf(first);
    for (let i = 1; i < 6; i++) expect((await POST(await upload(jpeg, cookie))).status).toBe(201);
    expect((await POST(await upload(jpeg, cookie))).status).toBe(400);
    expect(await getPrisma().rascunhoFoto.count()).toBe(6);
  });

  it("GET e DELETE só com o cookie dono do rascunho (sem cookie ou de outra pessoa: 404)", async () => {
    const jpeg = new Blob([new Uint8Array(await sampleJpeg(200, 200))], { type: "image/jpeg" });
    const a = await POST(await upload(jpeg, undefined, "1.1.1.1"));
    const b = await POST(await upload(jpeg, undefined, "2.2.2.2"));
    const fotoA = (await getPrisma().rascunhoFoto.findFirstOrThrow()).id;

    expect((await getFoto(new Request("http://localhost/x"), ctx(fotoA))).status).toBe(404);
    expect((await getFoto(withCookie(cookieOf(b)), ctx(fotoA))).status).toBe(404);
    expect(
      (await deleteFoto(withCookie(cookieOf(b), { method: "DELETE" }), ctx(fotoA))).status,
    ).toBe(404);
    expect(await getPrisma().rascunhoFoto.count()).toBe(2);

    const mine = await getFoto(withCookie(cookieOf(a)), ctx(fotoA));
    expect(mine.status).toBe(200);
    expect(mine.headers.get("content-type")).toBe("image/jpeg");
    expect(mine.headers.get("cache-control")).toMatch(/no-store/);

    const list = await listar(withCookie(cookieOf(a)));
    expect((await list.json()).fotos).toEqual([fotoA]);
    expect((await (await listar(new Request("http://localhost/x"))).json()).fotos).toEqual([]);

    expect(
      (await deleteFoto(withCookie(cookieOf(a), { method: "DELETE" }), ctx(fotoA))).status,
    ).toBe(204);
    expect(await getPrisma().rascunhoFoto.count()).toBe(1);
  });

  it("limita rascunhos novos por IP por hora", async () => {
    const jpeg = new Blob([new Uint8Array(await sampleJpeg(100, 100))], { type: "image/jpeg" });
    let bloqueados = 0;
    for (let i = 0; i < 22; i++) {
      const res = await POST(await upload(jpeg, undefined, "7.7.7.7"));
      if (res.status === 429) bloqueados++;
    }
    expect(bloqueados).toBe(2);
    expect(await getPrisma().rascunhoPedido.count()).toBe(20);
  });
});
