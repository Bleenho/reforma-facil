import { describe, expect, it } from "vitest";
import { canTransition, TRANSITIONS } from "./status";

describe("regra de status do pedido", () => {
  it("permite o caminho normal até concluir", () => {
    const path = [
      "aberto",
      "pego",
      "visita_marcada",
      "orcado",
      "em_negociacao",
      "fechado",
      "concluido",
    ] as const;
    for (let i = 0; i < path.length - 1; i++) {
      expect(canTransition(path[i]!, path[i + 1]!)).toBe(true);
    }
  });

  it("recusa transições inválidas", () => {
    expect(canTransition("aberto", "fechado")).toBe(false);
    expect(canTransition("aberto", "orcado")).toBe(false);
    expect(canTransition("concluido", "aberto")).toBe(false);
    expect(canTransition("cancelado", "aberto")).toBe(false);
    expect(canTransition("fechado", "aberto")).toBe(false);
  });

  it("cancelamento vale até o fechamento e depois do fechamento (serviço cancelado)", () => {
    for (const s of [
      "aberto",
      "pego",
      "visita_marcada",
      "orcado",
      "em_negociacao",
      "fechado",
    ] as const) {
      expect(canTransition(s, "cancelado")).toBe(true);
    }
    expect(TRANSITIONS.concluido).toEqual([]);
    expect(TRANSITIONS.cancelado).toEqual([]);
  });

  it("recusa do orçamento e soltar levam o pedido de volta para a fila", () => {
    for (const s of ["pego", "visita_marcada", "orcado", "em_negociacao"] as const) {
      expect(canTransition(s, "aberto")).toBe(true);
    }
  });
});
