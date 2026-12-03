import { describe, expect, it, vi } from "vitest";

vi.mock("@/server/auth/auth", () => ({ getAuth: () => ({}) }));

import { authorizePathAfterLogin, queryFromSearchParams } from "./oauth-flow";

describe("fluxo OAuth do MCP", () => {
  it("depois do login volta ao /oauth2/authorize sem os campos da assinatura", () => {
    const q =
      "response_type=code&client_id=abc&redirect_uri=https%3A%2F%2Fclaude.ai%2Fcb&state=x" +
      "&prompt=login+consent&max_age=0&exp=1&ba_iat=2&ba_param=ba_iat&ba_param=exp&sig=zzz";
    const path = authorizePathAfterLogin(q);
    expect(path.startsWith("/api/auth/oauth2/authorize?")).toBe(true);
    const params = new URLSearchParams(path.split("?")[1]);
    expect(params.get("client_id")).toBe("abc");
    expect(params.get("redirect_uri")).toBe("https://claude.ai/cb");
    expect(params.get("prompt")).toBe("consent");
    for (const k of ["sig", "exp", "ba_iat", "ba_param", "max_age"])
      expect(params.has(k)).toBe(false);
  });

  it("prompt só com login some", () => {
    const params = new URLSearchParams(
      authorizePathAfterLogin("client_id=a&prompt=login").split("?")[1],
    );
    expect(params.has("prompt")).toBe(false);
  });

  it("monta a query a partir dos searchParams (valores repetidos inclusive)", () => {
    expect(queryFromSearchParams({ a: "1", b: ["x", "y"], c: undefined })).toBe("a=1&b=x&b=y");
  });
});
