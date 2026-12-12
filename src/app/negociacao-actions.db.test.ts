import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => import("@/test/next-mocks").then((m) => m.headersMock));
vi.mock("next/cache", () => import("@/test/next-mocks").then((m) => m.cacheMock));
vi.mock("@/server/auth/auth", () => import("@/test/next-mocks").then((m) => m.authMock));

import { createPasswordUser, resetDatabase } from "@/test/db";
import { redirectOf, setSessionUser } from "@/test/session-state";
import * as avaliacao from "./avaliacao-actions";
import * as neg from "./negociacao-actions";

const fd = (data: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(data)) f.set(k, v);
  return f;
};

describe("actions de negociação e avaliação: papel checado no servidor", () => {
  let dono: string;
  beforeEach(async () => {
    await resetDatabase();
    dono = await createPasswordUser({ email: "dono@exemplo.com", password: "senha-certa-123" });
  });

  const base = {
    pedidoId: "1",
    orcamentoId: "1",
    rodadaId: "1",
    visitaId: "1",
    negocioId: "1",
    avaliacaoId: "1",
    parcelaId: "1",
    etapaId: "1",
  };
  const actions: [string, (s: { error: null }, f: FormData) => Promise<unknown>][] = [
    ["propor visita", neg.proporVisitaAction],
    ["responder visita", neg.responderVisitaAction],
    ["cancelar visita", neg.cancelarVisitaAction],
    ["enviar orçamento", neg.enviarOrcamentoAction],
    ["aceitar orçamento", neg.aceitarOrcamentoAction],
    ["contraproposta", neg.contrapropostaAction],
    ["recusar orçamento", neg.recusarOrcamentoAction],
    ["responder contraproposta", neg.responderContrapropostaAction],
    ["remarcar serviço", neg.remarcarServicoAction],
    ["cancelar serviço", neg.cancelarServicoAction],
    ["marcar feito", neg.marcarFeitoAction],
    ["confirmar conclusão", neg.confirmarConclusaoAction],
    ["liberar parcela", neg.liberarParcelaAction],
    ["marcar parcela como paga", neg.marcarParcelaPagaAction],
    ["enviar etapa", neg.enviarEtapaAction],
    ["reenviar etapa", neg.reenviarEtapaAction],
    ["aprovar etapa", neg.aprovarEtapaAction],
    ["pedir ajuste da etapa", neg.pedirAjusteEtapaAction],
    ["avaliar", avaliacao.avaliarAction],
    ["responder avaliação", avaliacao.responderAvaliacaoAction],
  ];

  it.each(actions)("%s: sem sessão vai ao login; dono é negado", async (_n, action) => {
    setSessionUser(null);
    const target = await redirectOf(() => action({ error: null }, fd(base)));
    expect(target === "/entrar" || target === "/cliente/entrar").toBe(true);
    setSessionUser(dono);
    expect(await redirectOf(() => action({ error: null }, fd(base)))).toBe("/acesso-negado");
  });

  it("papel certo passa pela checagem de papel (e recebe o erro do servidor)", async () => {
    const prestador = await createPasswordUser({
      email: "p@exemplo.com",
      password: "senha-certa-123",
      role: "prestador",
    });
    setSessionUser(prestador);
    expect(await neg.liberarParcelaAction({ error: null }, fd(base))).toEqual({
      error: "Parcela não encontrada.",
    });
    expect(await neg.marcarParcelaPagaAction({ error: null }, fd(base))).toEqual({
      error: "Parcela não encontrada.",
    });
    expect(await neg.enviarEtapaAction({ error: null }, fd(base))).toEqual({
      error: "Negócio não encontrado.",
    });
    // O cliente não passa nas ações do prestador.
    const cliente = await createPasswordUser({
      email: "c@exemplo.com",
      password: "senha-certa-123",
      role: "cliente",
    });
    setSessionUser(cliente);
    expect(await redirectOf(() => neg.liberarParcelaAction({ error: null }, fd(base)))).toBe(
      "/acesso-negado",
    );
  });

  it("moderar: só dono", async () => {
    setSessionUser(null);
    expect(await redirectOf(() => avaliacao.moderarAction({ error: null }, fd(base)))).toBe(
      "/entrar",
    );
  });
});
