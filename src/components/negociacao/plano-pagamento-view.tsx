import { formatDate } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { type PlanoParcela, TIPO_LABEL } from "@/server/orcamento/plano";

/**
 * Plano de pagamento em reais (a partir de centavos). Entrada, parcelas com data
 * e o pagamento na conclusão. Sem parcelas (orçamento antigo): à vista na conclusão.
 */
export function PlanoPagamentoView({
  parcelas,
  valorCentavos,
}: {
  parcelas: PlanoParcela[];
  valorCentavos: number;
}) {
  if (parcelas.length === 0) {
    return (
      <div data-testid="plano-pagamento" className="grid gap-1 text-sm">
        <p className="font-medium">Forma de pagamento</p>
        <p>À vista na conclusão do serviço: {formatBRL(valorCentavos)}</p>
      </div>
    );
  }
  return (
    <div data-testid="plano-pagamento" className="grid gap-1 text-sm">
      <p className="font-medium">Forma de pagamento</p>
      <ol className="grid gap-1">
        {parcelas.map((p, i) => (
          <li
            key={i}
            className="flex flex-wrap justify-between gap-2 rounded-md bg-muted/50 px-2 py-1"
          >
            <span>
              {TIPO_LABEL[p.tipo]}
              {p.venceEm ? ` · até ${formatDate(p.venceEm)}` : ""}
            </span>
            <span className="font-medium">{formatBRL(p.valorCentavos)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
