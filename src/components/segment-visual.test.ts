import { describe, expect, it } from "vitest";
import { segmentVisual } from "./segment-visual";

describe("visual dos serviços", () => {
  it("os 4 serviços da marca têm cor e ícone próprios", () => {
    const tons = ["reforma", "limpeza", "frete", "guincho"].map((s) => segmentVisual(s).tone);
    expect(new Set(tons).size).toBe(4);
    expect(segmentVisual("reforma").tagline).toBe("Rápida");
    expect(segmentVisual("frete").tagline).toBe("Rápido");
  });

  it("segmento novo (ou sem slug) cai no visual padrão", () => {
    const padrao = segmentVisual("dedetizacao");
    expect(padrao.tone).toBe("var(--seg-padrao)");
    expect(padrao.tagline).toBeNull();
    expect(segmentVisual(undefined)).toEqual(padrao);
    expect(segmentVisual("")).toEqual(padrao);
  });
});
