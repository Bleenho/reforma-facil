import { beforeEach, describe, expect, it } from "vitest";
import { getPrisma } from "@/lib/db/prisma";
import { createClientUser, createPasswordUser } from "@/test/db";
import { changePassword } from "@/server/auth/change-password";
import { revokeMcpAccess } from "@/server/mcp/access";
import {
  getMcpToken,
  RESOURCE,
  resetWithMcpResource,
  sessionCookie,
  startAuthorize,
} from "@/test/oauth";
import { POST } from "./route";

// Fluxo OAuth de verdade (Better Auth): registra o cliente MCP, entra, autoriza,
// troca o código pelo token e chama /api/mcp. Só dono ativo usa as ferramentas.

async function mcp(token: string | null, method: string, params: object = {}) {
  const res = await POST(
    new Request(RESOURCE, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        "mcp-protocol-version": "2025-06-18",
        ...(token ? { authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
    }),
  );
  return { status: res.status, text: await res.text(), headers: res.headers };
}

describe("/api/mcp", () => {
  beforeEach(resetWithMcpResource);

  it("sem token: 401 com o caminho da descoberta OAuth", async () => {
    const r = await mcp(null, "tools/list");
    expect(r.status).toBe(401);
    expect(r.headers.get("www-authenticate")).toContain("resource_metadata=");
  });

  it("token inválido: 401", async () => {
    const r = await mcp("abc.def.ghi", "tools/list");
    expect(r.status).toBe(401);
  });

  it("dono: lista as ferramentas e cria um segmento (com log)", async () => {
    const donoId = await createPasswordUser({
      email: "dono@exemplo.com",
      password: "senha-certa-123",
    });
    const token = await getMcpToken(await sessionCookie("dono@exemplo.com", "senha-certa-123"));

    const list = await mcp(token, "tools/list");
    expect(list.status).toBe(200);
    expect(list.text).toContain("listar_pedidos");
    expect(list.text).toContain("criar_segmento");

    const call = await mcp(token, "tools/call", {
      name: "criar_segmento",
      arguments: { nome: "Jardinagem" },
    });
    expect(call.status).toBe(200);
    expect(call.text).not.toContain('"isError":true');
    expect(await getPrisma().segmento.count({ where: { nome: "Jardinagem" } })).toBe(1);
    const log = await getPrisma().acaoMcp.findFirstOrThrow();
    expect(log).toMatchObject({ userId: donoId, ferramenta: "criar_segmento", ok: true });
  });

  it("prestador com token válido: 403, nenhuma ferramenta", async () => {
    await createPasswordUser({
      email: "pintor@exemplo.com",
      password: "senha-certa-123",
      role: "prestador",
    });
    const token = await getMcpToken(await sessionCookie("pintor@exemplo.com", "senha-certa-123"));
    const r = await mcp(token, "tools/list");
    expect(r.status).toBe(403);
    expect(r.text).not.toContain("listar_pedidos");
  });

  it("dono desativado depois de conectar: acesso negado na hora", async () => {
    const donoId = await createPasswordUser({
      email: "dono@exemplo.com",
      password: "senha-certa-123",
    });
    const token = await getMcpToken(await sessionCookie("dono@exemplo.com", "senha-certa-123"));
    await getPrisma().user.update({ where: { id: donoId }, data: { active: false } });
    const r = await mcp(token, "tools/list");
    expect(r.status).toBe(403);
    expect(r.text).not.toContain("listar_pedidos");
  });

  it("dono com troca de senha pendente: sem ferramentas até trocar", async () => {
    await createPasswordUser({
      email: "dono@exemplo.com",
      password: "senha-certa-123",
      mustChangePassword: true,
    });
    const token = await getMcpToken(await sessionCookie("dono@exemplo.com", "senha-certa-123"));
    const r = await mcp(token, "tools/list");
    expect(r.status).toBe(403);
  });

  it("desconectar em Minha conta corta o acesso na hora", async () => {
    const donoId = await createPasswordUser({
      email: "dono@exemplo.com",
      password: "senha-certa-123",
    });
    const token = await getMcpToken(await sessionCookie("dono@exemplo.com", "senha-certa-123"));
    expect((await mcp(token, "tools/list")).status).toBe(200);
    await revokeMcpAccess(donoId);
    expect((await mcp(token, "tools/list")).status).toBe(403);
    expect(await getPrisma().oauthRefreshToken.count({ where: { userId: donoId } })).toBe(0);
  });

  it("trocar a senha desconecta o Claude", async () => {
    const donoId = await createPasswordUser({
      email: "dono@exemplo.com",
      password: "senha-certa-123",
    });
    const token = await getMcpToken(await sessionCookie("dono@exemplo.com", "senha-certa-123"));
    const changed = await changePassword(donoId, {
      currentPassword: "senha-certa-123",
      newPassword: "outra-senha-456",
      confirmPassword: "outra-senha-456",
    });
    expect(changed.ok).toBe(true);
    expect((await mcp(token, "tools/list")).status).toBe(403);
  });

  it("cliente OAuth com retorno para outro site não recebe código nem chega a autorizar", async () => {
    await createPasswordUser({ email: "dono@exemplo.com", password: "senha-certa-123" });
    const cookie = await sessionCookie("dono@exemplo.com", "senha-certa-123");
    const { next } = await startAuthorize(cookie, "https://evil.example/cb").catch(() => ({
      next: new URL("http://localhost/registro-recusado"),
    }));
    expect(next.hostname).not.toBe("evil.example");
    expect(next.pathname).not.toBe("/mcp/autorizar");
  });

  it("cliente não consegue sessão por senha", async () => {
    await createClientUser("cliente@exemplo.com");
    const cookie = await sessionCookie("cliente@exemplo.com", "qualquer-senha-123").catch(() => "");
    expect(cookie).not.toContain("session_token");
  });
});
