import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/server/avaliacoes/avaliacoes", () => ({
  enviarLembretesAvaliacao: vi.fn(async () => 2),
}));
vi.mock("@/server/avisos/avisos", () => ({ retryFailedEmails: vi.fn(async () => 1) }));
vi.mock("@/server/pedidos/rascunhos", () => ({ limparRascunhosVencidos: vi.fn(async () => 3) }));

import { POST } from "./route";

const SECRET = "segredo-dos-jobs-com-mais-de-32-caracteres";
const call = (auth?: string) =>
  POST(
    new Request("http://localhost/api/jobs/diarios", {
      method: "POST",
      headers: auth ? { authorization: auth } : {},
    }),
  );

describe("tarefas diárias", () => {
  afterEach(() => {
    delete process.env.JOBS_SECRET;
  });

  it("sem segredo configurado, ninguém roda", async () => {
    expect((await call(`Bearer ${SECRET}`)).status).toBe(401);
  });

  it("só com o segredo certo", async () => {
    process.env.JOBS_SECRET = SECRET;
    expect((await call()).status).toBe(401);
    expect((await call("Bearer errado")).status).toBe(401);
    const res = await call(`Bearer ${SECRET}`);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ lembretes: 2, emailsReenviados: 1, rascunhosApagados: 3 });
  });
});
