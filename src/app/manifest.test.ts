import { describe, expect, it } from "vitest";
import manifest from "./manifest";

describe("manifest do aplicativo", () => {
  it("abre como app, sem barra do navegador, pela rota /app", () => {
    const m = manifest();
    expect(m.display).toBe("standalone");
    expect(m.start_url).toBe("/app");
    expect(m.lang).toBe("pt-BR");
    expect(m.name).toBe("De Forma Rápida");
  });

  it("tem ícones 192, 512 e um maskable (Android recorta o ícone)", () => {
    const icons = manifest().icons ?? [];
    expect(icons.map((i) => i.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
    expect(icons.some((i) => i.purpose === "maskable")).toBe(true);
  });
});
