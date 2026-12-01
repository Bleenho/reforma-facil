import { describe, expect, it } from "vitest";
import { segmentVisual, taglineFor } from "./segment-visual";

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

describe("nome e logo do serviço", () => {
  it("não repete 'Rápida' quando o nome do segmento já tem a palavra", () => {
    const v = segmentVisual("reforma-rapida");
    expect(v.logo).toBe("/marca/segmentos/reforma.png");
    expect(taglineFor("Reforma Rápida", v)).toBeNull();
    expect(taglineFor("Reforma", segmentVisual("reforma"))).toBe("Rápida");
    expect(taglineFor("Dedetização", segmentVisual("dedetizacao"))).toBeNull();
  });
});
