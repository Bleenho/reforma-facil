import { describe, expect, it } from "vitest";
import {
  formatDate,
  parseDateOnly,
  parseDateTimeLocal,
  startOfTodayBR,
  toDateInput,
} from "./dates";
import { formatBRL, parseBRL } from "./money";

describe("dinheiro", () => {
  it("lê valores em reais e devolve centavos", () => {
    expect(parseBRL("1.500,00")).toBe(150000);
    expect(parseBRL("R$ 1.500,50")).toBe(150050);
    expect(parseBRL("1500")).toBe(150000);
    expect(parseBRL("1500.5")).toBe(150050);
    expect(parseBRL("1.500")).toBe(150000);
    expect(parseBRL("2.000.000")).toBe(200000000);
    expect(parseBRL("abc")).toBeNull();
    expect(parseBRL("")).toBeNull();
    expect(parseBRL("1,234,5")).toBeNull();
  });
  it("formata em reais", () => {
    expect(formatBRL(150050).replace(/\s/g, " ")).toBe("R$ 1.500,50");
  });
});

describe("datas em Brasília", () => {
  it("data do serviço fica no mesmo dia", () => {
    const d = parseDateOnly("2026-12-05")!;
    expect(d.toISOString()).toBe("2026-12-05T15:00:00.000Z");
    expect(toDateInput(d)).toBe("2026-12-05");
    expect(formatDate(d)).toContain("05/12/2026");
    expect(parseDateOnly("05/12/2026")).toBeNull();
  });
  it("data e hora da visita", () => {
    expect(parseDateTimeLocal("2026-12-05T14:30")!.toISOString()).toBe("2026-12-05T17:30:00.000Z");
    expect(parseDateTimeLocal("2026-12-05")).toBeNull();
  });
  it("início do dia em Brasília", () => {
    expect(startOfTodayBR(new Date("2026-11-27T02:00:00Z")).toISOString()).toBe(
      "2026-11-26T03:00:00.000Z",
    );
  });
});
