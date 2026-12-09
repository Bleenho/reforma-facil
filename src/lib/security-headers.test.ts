import { describe, expect, it } from "vitest";
import { HSTS, securityHeaders } from "./security-headers";

const all = (env: string) => securityHeaders(env).find((r) => r.source === "/:path*")!.headers;

describe("cabeçalhos de segurança", () => {
  it("manda o navegador usar sempre https em produção", () => {
    expect(all("production")).toContainEqual(HSTS);
    expect(HSTS.value).toBe("max-age=31536000");
  });

  it("não manda HSTS fora de produção (localhost é http)", () => {
    expect(all("development").some((h) => h.key === "Strict-Transport-Security")).toBe(false);
    expect(all("test").some((h) => h.key === "Strict-Transport-Security")).toBe(false);
  });

  it("mantém os demais cabeçalhos e o no-referrer das páginas com token", () => {
    const keys = all("production").map((h) => h.key);
    expect(keys).toEqual(
      expect.arrayContaining(["X-Content-Type-Options", "X-Frame-Options", "Referrer-Policy"]),
    );
    const convite = securityHeaders("production").find((r) => r.source === "/convite/:token*");
    expect(convite?.headers).toEqual([{ key: "Referrer-Policy", value: "no-referrer" }]);
  });

  it("o service worker nunca fica em cache", () => {
    const sw = securityHeaders("production").find((r) => r.source === "/sw.js");
    expect(sw?.headers).toContainEqual({
      key: "Cache-Control",
      value: "no-cache, no-store, must-revalidate",
    });
  });
});
