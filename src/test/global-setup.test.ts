import { describe, expect, it } from "vitest";
import { assertLocalDatabase } from "./global-setup";

describe("assertLocalDatabase", () => {
  it("aceita banco local", () => {
    expect(() => assertLocalDatabase("postgresql://u:p@localhost:5432/reforma_test")).not.toThrow();
    expect(() => assertLocalDatabase("postgresql://u:p@127.0.0.1:5432/x")).not.toThrow();
  });

  it("recusa banco remoto", () => {
    expect(() => assertLocalDatabase("postgresql://u:p@db.exemplo.com:5432/x")).toThrow(/local/);
  });

  it("recusa URL inválida", () => {
    expect(() => assertLocalDatabase("")).toThrow(/inválida/);
  });
});
