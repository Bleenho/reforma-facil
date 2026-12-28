"use client";

import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toDateInput } from "@/lib/dates";
import { formatBRL, parseBRL } from "@/lib/money";
import {
  MAX_PARCELAS,
  planoEntradaEParcelas,
  planoEntradaERestante,
  type PlanoParcela,
  planoParaJson,
  somaPlano,
  TIPO_LABEL,
  type TipoParcela,
} from "@/server/orcamento/plano";

type Modelo = "avista" | "entrada_restante" | "entrada_parcelas";

type Linha = { tipo: TipoParcela; valor: string; venceEm: string };

const MODELOS: { value: Modelo; label: string }[] = [
  { value: "avista", label: "À vista na conclusão" },
  { value: "entrada_restante", label: "Entrada + restante na conclusão" },
  { value: "entrada_parcelas", label: "Entrada + parcelas + conclusão" },
];

const DAY_MS = 24 * 60 * 60 * 1000;

const emReais = (centavos: number) => (centavos / 100).toFixed(2).replace(".", ",");

function linhasDe(parcelas: PlanoParcela[]): Linha[] {
  return parcelas.map((p) => ({
    tipo: p.tipo,
    valor: emReais(p.valorCentavos),
    venceEm: p.venceEm ? toDateInput(p.venceEm) : "",
  }));
}

/** Monta as linhas de um modelo pronto para o total (30% de entrada, 2 parcelas de 30 em 30 dias). */
function modeloPronto(modelo: Modelo, total: number): Linha[] {
  if (total <= 0 || modelo === "avista") return [];
  const entrada = Math.min(Math.max(1, Math.round(total * 0.3)), total - 1);
  if (total < 2) return [];
  if (modelo === "entrada_restante") return linhasDe(planoEntradaERestante(total, entrada));
  const primeiro = new Date(Date.now() + 30 * DAY_MS);
  return linhasDe(planoEntradaEParcelas(total, entrada, 2, primeiro));
}

/** Lê as linhas da tela como parcelas (centavos); null se algum valor ou data está incompleto. */
function parcelasDe(linhas: Linha[]): PlanoParcela[] | null {
  const out: PlanoParcela[] = [];
  for (const l of linhas) {
    const valor = parseBRL(l.valor);
    if (valor === null) return null;
    let venceEm: Date | null = null;
    if (l.tipo === "intermediaria") {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(l.venceEm)) return null;
      venceEm = new Date(`${l.venceEm}T12:00:00-03:00`);
    }
    out.push({ tipo: l.tipo, valorCentavos: valor, venceEm });
  }
  return out;
}

/**
 * Escolha do plano de pagamento no formulário do orçamento e da contraproposta:
 * modelo pronto, ajuste das parcelas, total e restante calculados na tela. O
 * plano segue no campo `name` como JSON (o servidor valida tudo de novo).
 * O total vem do campo de valor (`valorInputId`) ou, na falta dele, de `valorBaseCentavos`.
 */
export function PlanoPagamentoField({
  name = "plano",
  valorInputId,
  valorBaseCentavos = null,
}: {
  name?: string;
  valorInputId?: string;
  valorBaseCentavos?: number | null;
}) {
  const [modelo, setModelo] = useState<Modelo>("avista");
  const [linhas, setLinhas] = useState<Linha[]>([]);
  const [digitado, setDigitado] = useState<number | null>(null);

  // Acompanha o campo de valor do formulário.
  useEffect(() => {
    if (!valorInputId) return;
    const input = document.getElementById(valorInputId) as HTMLInputElement | null;
    if (!input) return;
    const ler = () => setDigitado(input.value.trim() ? parseBRL(input.value) : null);
    ler();
    input.addEventListener("input", ler);
    return () => input.removeEventListener("input", ler);
  }, [valorInputId]);

  const total = digitado ?? valorBaseCentavos ?? 0;
  const parcelas = useMemo(() => parcelasDe(linhas), [linhas]);
  const soma = parcelas ? somaPlano(parcelas) : null;
  const restante = soma === null ? null : total - soma;

  function escolher(next: Modelo) {
    setModelo(next);
    setLinhas(modeloPronto(next, total));
  }

  function mudar(i: number, campo: "valor" | "venceEm", valor: string) {
    setLinhas((cur) => cur.map((l, j) => (j === i ? { ...l, [campo]: valor } : l)));
  }

  function acrescentarParcela() {
    setLinhas((cur) => {
      if (cur.length >= MAX_PARCELAS || cur.length === 0) return cur;
      const ultima = cur.length - 1; // a conclusão fica sempre por último
      const novo: Linha = {
        tipo: "intermediaria",
        valor: "",
        venceEm: toDateInput(new Date(Date.now() + 30 * DAY_MS)),
      };
      return [...cur.slice(0, ultima), novo, ...cur.slice(ultima)];
    });
  }

  function tirarParcela(i: number) {
    setLinhas((cur) => cur.filter((_, j) => j !== i));
  }

  // Plano incompleto vai como "invalido": o servidor recusa (e não trata como à vista).
  const json = modelo === "avista" ? "" : parcelas ? planoParaJson(parcelas) : "invalido";

  return (
    <fieldset className="grid gap-3 rounded-xl border p-3" data-testid="plano-field">
      <legend className="px-1 text-sm font-medium">Forma de pagamento</legend>
      <div className="grid gap-2">
        <Label htmlFor={`${name}-modelo`}>Modelo</Label>
        <select
          id={`${name}-modelo`}
          value={modelo}
          onChange={(e) => escolher(e.target.value as Modelo)}
          className="h-11 w-full rounded-lg border border-input bg-card px-3 text-base"
        >
          {MODELOS.map((m) => (
            <option key={m.value} value={m.value}>
              {m.label}
            </option>
          ))}
        </select>
      </div>

      {modelo === "avista" ? (
        <p className="text-sm text-muted-foreground">Tudo é pago quando o serviço for concluído.</p>
      ) : total <= 1 ? (
        <p className="text-sm text-muted-foreground">
          Informe o valor do orçamento e escolha o modelo de novo para montar as parcelas.
        </p>
      ) : (
        <>
          <ul className="grid gap-2">
            {linhas.map((l, i) => (
              <li key={i} className="grid gap-2 rounded-lg bg-muted/40 p-2">
                <span className="text-sm font-medium">{TIPO_LABEL[l.tipo]}</span>
                <div className="flex flex-wrap items-end gap-2">
                  <div className="grid gap-1">
                    <Label htmlFor={`${name}-v-${i}`} className="text-xs">
                      Valor (R$)
                    </Label>
                    <Input
                      id={`${name}-v-${i}`}
                      inputMode="decimal"
                      value={l.valor}
                      maxLength={20}
                      onChange={(e) => mudar(i, "valor", e.target.value)}
                      className="h-11 w-36 text-base"
                    />
                  </div>
                  {l.tipo === "intermediaria" ? (
                    <div className="grid gap-1">
                      <Label htmlFor={`${name}-d-${i}`} className="text-xs">
                        Até a data
                      </Label>
                      <Input
                        id={`${name}-d-${i}`}
                        type="date"
                        value={l.venceEm}
                        onChange={(e) => mudar(i, "venceEm", e.target.value)}
                        className="h-11 text-base"
                      />
                    </div>
                  ) : null}
                  {l.tipo === "intermediaria" ? (
                    <Button type="button" variant="ghost" onClick={() => tirarParcela(i)}>
                      Tirar
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
          {linhas.length < MAX_PARCELAS && linhas.length > 0 ? (
            <Button type="button" variant="ghost" className="w-fit" onClick={acrescentarParcela}>
              + Outra parcela
            </Button>
          ) : null}
          <p className="text-sm" data-testid="plano-resumo" aria-live="polite">
            Total do orçamento: <strong>{formatBRL(total)}</strong> · Soma das parcelas:{" "}
            <strong>{soma === null ? "—" : formatBRL(soma)}</strong>
            {restante === null ? (
              <> · Confira os valores e as datas.</>
            ) : restante === 0 ? (
              <> · Tudo certo, nada sobra nem falta.</>
            ) : restante > 0 ? (
              <>
                {" "}
                · Falta distribuir <strong>{formatBRL(restante)}</strong>.
              </>
            ) : (
              <>
                {" "}
                · Passou <strong>{formatBRL(-restante)}</strong> do valor.
              </>
            )}
          </p>
        </>
      )}
      <input type="hidden" name={name} value={json} />
    </fieldset>
  );
}
