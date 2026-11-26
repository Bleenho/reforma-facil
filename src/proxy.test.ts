import { describe, expect, it } from "vitest";
import { wwwRedirectTarget } from "./proxy";

describe("redirecionamento do www", () => {
  it("leva o www para o domínio principal, mantendo caminho e parâmetros", () => {
    expect(wwwRedirectTarget("www.reformarapidabrasil.com.br", "/orcamento?segmento=reforma")).toBe(
      "https://reformarapidabrasil.com.br/orcamento?segmento=reforma",
    );
    expect(wwwRedirectTarget("WWW.reformarapidabrasil.com.br:443", "/")).toBe(
      "https://reformarapidabrasil.com.br/",
    );
  });

  it("não mexe no domínio principal nem em localhost", () => {
    expect(wwwRedirectTarget("reformarapidabrasil.com.br", "/")).toBeNull();
    expect(wwwRedirectTarget("127.0.0.1:3000", "/")).toBeNull();
    expect(wwwRedirectTarget(null, "/")).toBeNull();
    expect(wwwRedirectTarget("www.", "/")).toBeNull();
  });
});
