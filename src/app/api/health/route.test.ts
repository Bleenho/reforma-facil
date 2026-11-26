import { describe, expect, it, vi } from "vitest";

const queryRaw = vi.fn();
vi.mock("@/lib/db/prisma", () => ({
  getPrisma: () => ({ $queryRaw: queryRaw }),
}));

import { GET } from "./route";

describe("GET /api/health", () => {
  it("responde ok quando o banco responde", async () => {
    queryRaw.mockResolvedValue([{ "?column?": 1 }]);
    const res = await GET();
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
  });

  it("responde 503 sem detalhes quando o banco falha", async () => {
    queryRaw.mockRejectedValue(new Error("senha errada para usuário reforma"));
    const res = await GET();
    expect(res.status).toBe(503);
    const body = JSON.stringify(await res.json());
    expect(body).not.toContain("senha");
  });
});
