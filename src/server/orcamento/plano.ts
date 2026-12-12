import { z } from "zod";
import { startOfTodayBR, toDateInput, parseDateOnly } from "@/lib/dates";

/**
 * Plano de pagamento do orçamento: lista de parcelas em centavos. Sem dinheiro
 * passando pelo app: é só o combinado. "Calção" do prestador = Entrada.
 * Este arquivo é puro (sem banco), então a tela usa as mesmas regras do servidor.
 */
export type TipoParcela = "entrada" | "intermediaria" | "conclusao";

export type PlanoParcela = {
  tipo: TipoParcela;
  valorCentavos: number;
  /** Só nas intermediárias. */
  venceEm: Date | null;
};

export const MAX_PARCELAS = 12;
const DAY_MS = 24 * 60 * 60 * 1000;

export const TIPO_LABEL: Record<TipoParcela, string> = {
  entrada: "Entrada",
  intermediaria: "Parcela",
  conclusao: "Na conclusão",
};

/** Plano padrão: tudo na conclusão do serviço (também vale para orçamento antigo sem plano). */
export function planoAVista(valorCentavos: number): PlanoParcela[] {
  return [{ tipo: "conclusao", valorCentavos, venceEm: null }];
}

/** Entrada agora e o restante na conclusão. */
export function planoEntradaERestante(valorCentavos: number, entradaCentavos: number) {
  return [
    { tipo: "entrada" as const, valorCentavos: entradaCentavos, venceEm: null },
    { tipo: "conclusao" as const, valorCentavos: valorCentavos - entradaCentavos, venceEm: null },
  ];
}

/**
 * Entrada, depois `n` parcelas (a cada `intervaloDias`, a partir de `primeiroVencimento`)
 * e o último pedaço na conclusão. O restante é dividido em n + 1 partes; a conclusão
 * fica com as sobras de centavos.
 */
export function planoEntradaEParcelas(
  valorCentavos: number,
  entradaCentavos: number,
  n: number,
  primeiroVencimento: Date,
  intervaloDias = 30,
): PlanoParcela[] {
  const restante = valorCentavos - entradaCentavos;
  const partes = n + 1;
  const base = Math.floor(restante / partes);
  const plano: PlanoParcela[] = [
    { tipo: "entrada", valorCentavos: entradaCentavos, venceEm: null },
  ];
  for (let i = 0; i < n; i++) {
    plano.push({
      tipo: "intermediaria",
      valorCentavos: base,
      venceEm: new Date(primeiroVencimento.getTime() + i * intervaloDias * DAY_MS),
    });
  }
  plano.push({ tipo: "conclusao", valorCentavos: restante - base * n, venceEm: null });
  return plano;
}

export function somaPlano(parcelas: { valorCentavos: number }[]): number {
  return parcelas.reduce((total, p) => total + p.valorCentavos, 0);
}

/**
 * Confere o plano contra o valor do orçamento. Regras: de 1 a 12 parcelas;
 * valores inteiros positivos (centavos); soma igual ao valor; Entrada só na
 * primeira posição (no máximo uma); a última é a conclusão (só uma);
 * intermediárias com data de hoje até 12 meses, em ordem. Sem limite de entrada
 * (decisão do dono: o prestador define).
 */
export function validarPlano(
  parcelas: PlanoParcela[],
  valorCentavos: number,
  now = new Date(),
): { plano: PlanoParcela[] } | { error: string } {
  if (parcelas.length < 1 || parcelas.length > MAX_PARCELAS)
    return { error: `O plano precisa ter de 1 a ${MAX_PARCELAS} parcelas.` };
  for (const p of parcelas) {
    if (!Number.isSafeInteger(p.valorCentavos) || p.valorCentavos <= 0)
      return { error: "Cada parcela precisa ter um valor maior que zero." };
  }
  const soma = somaPlano(parcelas);
  if (soma !== valorCentavos)
    return { error: "A soma das parcelas precisa ser igual ao valor do orçamento." };
  const ultima = parcelas.length - 1;
  for (const [i, p] of parcelas.entries()) {
    if (p.tipo === "entrada" && i !== 0)
      return { error: "A entrada precisa ser a primeira parcela." };
    if (p.tipo === "conclusao" && i !== ultima)
      return { error: "O pagamento na conclusão precisa ser a última parcela." };
    if (i === ultima && p.tipo !== "conclusao")
      return { error: "A última parcela precisa ser o pagamento na conclusão." };
  }
  const hoje = startOfTodayBR(now);
  let anterior = 0;
  for (const p of parcelas) {
    if (p.tipo !== "intermediaria") {
      if (p.venceEm) return { error: "Só as parcelas do meio têm data de vencimento." };
      continue;
    }
    if (!p.venceEm) return { error: "Informe a data de cada parcela do meio." };
    if (p.venceEm < hoje) return { error: "As datas das parcelas precisam ser de hoje em diante." };
    if (p.venceEm.getTime() > now.getTime() + 365 * DAY_MS)
      return { error: "Escolha datas das parcelas nos próximos 12 meses." };
    if (p.venceEm.getTime() < anterior)
      return { error: "As datas das parcelas precisam estar em ordem." };
    anterior = p.venceEm.getTime();
  }
  return { plano: parcelas };
}

/** Forma que a tela manda (JSON no campo "plano"): datas como "AAAA-MM-DD". */
const parcelaJson = z.object({
  tipo: z.enum(["entrada", "intermediaria", "conclusao"]),
  valorCentavos: z.number().int(),
  venceEm: z.string().max(10).nullable().optional(),
});
const planoJson = z.array(parcelaJson).max(MAX_PARCELAS);

/** Lê o campo "plano" do formulário. Vazio = sem plano (vale à vista na conclusão). */
export function lerPlanoJson(raw: string): { plano: PlanoParcela[] | null } | { error: string } {
  const text = raw.trim();
  if (!text) return { plano: null };
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return { error: "Plano de pagamento inválido." };
  }
  const parsed = planoJson.safeParse(json);
  if (!parsed.success) return { error: "Plano de pagamento inválido." };
  const plano: PlanoParcela[] = [];
  for (const p of parsed.data) {
    let venceEm: Date | null = null;
    if (p.venceEm) {
      venceEm = parseDateOnly(p.venceEm);
      if (!venceEm) return { error: "Uma das datas das parcelas é inválida." };
    }
    plano.push({ tipo: p.tipo, valorCentavos: p.valorCentavos, venceEm });
  }
  return { plano };
}

/** Plano de volta para o JSON da tela. */
export function planoParaJson(parcelas: PlanoParcela[]): string {
  return JSON.stringify(
    parcelas.map((p) => ({
      tipo: p.tipo,
      valorCentavos: p.valorCentavos,
      venceEm: p.venceEm ? toDateInput(p.venceEm) : null,
    })),
  );
}
