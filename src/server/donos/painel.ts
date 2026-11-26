import { parseDateOnly } from "@/lib/dates";
import { valorFechadoNoPeriodo } from "@/server/orcamento/negocio";
import { contagemPorStatus } from "./pedidos";

/** Comissão da empresa (informativa): `COMISSAO_PERCENTUAL`, padrão 15%. */
export function comissaoPercentual(): number {
  const raw = Number(process.env.COMISSAO_PERCENTUAL ?? "15");
  return Number.isFinite(raw) && raw >= 0 && raw <= 100 ? raw / 100 : 0.15;
}

const fmt = (d: Date) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(d);

/** Período da URL; padrão: mês atual (horário de Brasília). */
export function parsePeriodo(params: { de?: string; ate?: string }, now = new Date()) {
  const valid = (v?: string) => (v && parseDateOnly(v) ? v : undefined);
  const today = fmt(now);
  const deStr = valid(params.de) ?? `${today.slice(0, 8)}01`;
  const ateStr = valid(params.ate) ?? today;
  const de = new Date(`${deStr}T00:00:00.000-03:00`);
  const ate = new Date(`${ateStr}T23:59:59.999-03:00`);
  const br = (s: string) => s.split("-").reverse().join("/");
  return { de, ate, deStr, ateStr, label: `${br(deStr)} a ${br(ateStr)}` };
}

export async function painelDonos(de: Date, ate: Date) {
  const [counts, valor] = await Promise.all([
    contagemPorStatus(de, ate),
    valorFechadoNoPeriodo(de, ate),
  ]);
  const percentual = comissaoPercentual();
  return {
    counts,
    valorFechado: valor.total,
    negociosFechados: valor.quantidade,
    comissaoPercentual: percentual,
    comissaoEstimada: Math.round(valor.total * percentual * 100) / 100,
  };
}
