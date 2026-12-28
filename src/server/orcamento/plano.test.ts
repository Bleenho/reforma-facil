import { describe, expect, it } from "vitest";
import { parseDateOnly } from "@/lib/dates";
import {
  lerPlanoJson,
  MAX_PARCELAS,
  planoAVista,
  planoEntradaEParcelas,
  planoEntradaERestante,
  planoParaJson,
  somaPlano,
  validarPlano,
  type PlanoParcela,
} from "./plano";

const NOW = new Date("2026-12-12T15:00:00Z");
const d = (s: string) => parseDateOnly(s)!;
const entrada = (v: number): PlanoParcela => ({ tipo: "entrada", valorCentavos: v, venceEm: null });
const meio = (v: number, data: string): PlanoParcela => ({
  tipo: "intermediaria",
  valorCentavos: v,
  venceEm: d(data),
});
const fim = (v: number): PlanoParcela => ({ tipo: "conclusao", valorCentavos: v, venceEm: null });

describe("modelos prontos", () => {
  it("à vista na conclusão", () => {
    expect(planoAVista(100_00)).toEqual([fim(100_00)]);
  });

  it("entrada + restante na conclusão soma o valor", () => {
    const plano = planoEntradaERestante(1000_00, 300_00);
    expect(plano).toEqual([entrada(300_00), fim(700_00)]);
    expect(validarPlano(plano, 1000_00, NOW)).toEqual({ plano });
  });

  it("entrada + parcelas + conclusão divide o restante e a conclusão fica com as sobras", () => {
    const plano = planoEntradaEParcelas(1000_01, 300_00, 2, d("2027-01-10"));
    expect(plano.map((p) => p.tipo)).toEqual([
      "entrada",
      "intermediaria",
      "intermediaria",
      "conclusao",
    ]);
    expect(somaPlano(plano)).toBe(1000_01);
    expect(plano[1]!.valorCentavos).toBe(Math.floor(700_01 / 3));
    expect(validarPlano(plano, 1000_01, NOW)).toEqual({ plano });
  });
});

describe("validarPlano", () => {
  it("aceita só a conclusão (à vista) e sem limite de entrada", () => {
    expect("plano" in validarPlano([fim(500_00)], 500_00, NOW)).toBe(true);
    expect("plano" in validarPlano([entrada(999_00), fim(1_00)], 1000_00, NOW)).toBe(true);
  });

  it("recusa soma diferente do valor", () => {
    expect(validarPlano([entrada(100_00), fim(100_00)], 300_00, NOW)).toEqual({
      error: "A soma das parcelas precisa ser igual ao valor do orçamento.",
    });
  });

  it("recusa valores que não são inteiros positivos", () => {
    for (const bad of [0, -5, 10.5, Number.NaN]) {
      expect("error" in validarPlano([entrada(bad), fim(100_00)], 100_00 + bad, NOW)).toBe(true);
    }
  });

  it("recusa quantidade fora de 1 a 12", () => {
    expect("error" in validarPlano([], 100, NOW)).toBe(true);
    const muitas = [
      entrada(1),
      ...Array.from({ length: MAX_PARCELAS - 1 }, () => meio(1, "2027-01-10")),
      fim(1),
    ];
    expect("error" in validarPlano(muitas, muitas.length, NOW)).toBe(true);
  });

  it("entrada só na primeira posição e conclusão só na última", () => {
    expect("error" in validarPlano([fim(50), entrada(50)], 100, NOW)).toBe(true);
    expect("error" in validarPlano([entrada(50), entrada(50), fim(50)], 150, NOW)).toBe(true);
    expect("error" in validarPlano([entrada(50), meio(50, "2027-01-10")], 100, NOW)).toBe(true);
    expect("error" in validarPlano([fim(50), fim(50)], 100, NOW)).toBe(true);
  });

  it("parcelas do meio precisam de data de hoje a 12 meses, em ordem", () => {
    const base = (data: string | null): PlanoParcela => ({
      tipo: "intermediaria",
      valorCentavos: 50,
      venceEm: data ? d(data) : null,
    });
    expect("error" in validarPlano([base(null), fim(50)], 100, NOW)).toBe(true);
    expect("error" in validarPlano([base("2026-12-01"), fim(50)], 100, NOW)).toBe(true);
    expect("error" in validarPlano([base("2028-01-01"), fim(50)], 100, NOW)).toBe(true);
    expect("plano" in validarPlano([base("2026-12-12"), fim(50)], 100, NOW)).toBe(true);
    expect(
      "error" in validarPlano([base("2027-02-01"), base("2027-01-01"), fim(50)], 150, NOW),
    ).toBe(true);
  });

  it("só as parcelas do meio têm data", () => {
    const comData: PlanoParcela = {
      tipo: "conclusao",
      valorCentavos: 100,
      venceEm: d("2027-01-01"),
    };
    expect("error" in validarPlano([comData], 100, NOW)).toBe(true);
  });
});

describe("campo JSON do formulário", () => {
  it("vazio é sem plano; ida e volta mantém os dados", () => {
    expect(lerPlanoJson("  ")).toEqual({ plano: null });
    const plano = planoEntradaEParcelas(900_00, 300_00, 1, d("2027-01-10"));
    const json = planoParaJson(plano);
    const lido = lerPlanoJson(json);
    expect("plano" in lido && lido.plano).toEqual(plano);
  });

  it("recusa lixo, tipo desconhecido, centavo fracionado e data inexistente", () => {
    expect("error" in lerPlanoJson("invalido")).toBe(true);
    expect("error" in lerPlanoJson('[{"tipo":"calcao","valorCentavos":10}]')).toBe(true);
    expect("error" in lerPlanoJson('[{"tipo":"entrada","valorCentavos":10.5}]')).toBe(true);
    expect(
      "error" in
        lerPlanoJson('[{"tipo":"intermediaria","valorCentavos":10,"venceEm":"2026-02-31"}]'),
    ).toBe(true);
    expect("error" in lerPlanoJson("{}")).toBe(true);
  });
});
