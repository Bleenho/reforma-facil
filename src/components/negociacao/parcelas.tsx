import { liberarParcelaAction, marcarParcelaPagaAction } from "@/app/negociacao-actions";
import { ActionForm } from "@/components/action-form";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import { STATUS_PARCELA_LABEL } from "@/server/orcamento/parcelas";
import { TIPO_LABEL } from "@/server/orcamento/plano";
import type { listParcelas } from "@/server/orcamento/parcelas";

type Negocio = NonNullable<Awaited<ReturnType<typeof listParcelas>>>;

const COR_STATUS = {
  prevista: "bg-muted text-muted-foreground",
  liberada: "bg-primary/15 text-brand",
  paga: "bg-success/15 text-success",
} as const;

/**
 * Parcelas do negócio fechado, com status e histórico. Cliente e donos só veem;
 * só o prestador do pedido tem os botões Liberar e Marcar como paga (as actions
 * conferem de novo no servidor).
 */
export function Parcelas({
  negocio,
  pedidoId,
  isPrestador,
}: {
  negocio: Negocio;
  pedidoId: number;
  isPrestador: boolean;
}) {
  return (
    <div className="grid gap-2" data-testid="parcelas">
      <p className="font-medium">Pagamento</p>
      <ol className="grid gap-2">
        {negocio.parcelas.map((p) => (
          <li
            key={p.id}
            className="grid gap-2 rounded-xl bg-background/60 p-3"
            data-testid="parcela"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                {TIPO_LABEL[p.tipo]}
                {p.venceEm ? ` · até ${formatDate(p.venceEm)}` : ""}
              </span>
              <span className="flex items-center gap-2">
                <strong>{formatBRL(p.valorCentavos)}</strong>
                <span className={`rounded-full px-2 py-0.5 text-sm ${COR_STATUS[p.status]}`}>
                  {STATUS_PARCELA_LABEL[p.status]}
                </span>
              </span>
            </div>
            {isPrestador && p.status === "prevista" ? (
              negocio.exigeAprovacaoEtapa ? (
                <p className="text-sm text-muted-foreground">
                  Será liberada quando o cliente aprovar a etapa ligada a ela.
                </p>
              ) : (
                <ActionForm
                  action={liberarParcelaAction}
                  submitLabel="Liberar parcela"
                  buttonVariant="outline"
                >
                  <input type="hidden" name="pedidoId" value={pedidoId} />
                  <input type="hidden" name="parcelaId" value={p.id} />
                </ActionForm>
              )
            ) : null}
            {isPrestador && p.status === "liberada" ? (
              <ActionForm
                action={marcarParcelaPagaAction}
                submitLabel="Marcar como paga"
                confirmMessage="Confirmar que você recebeu esta parcela?"
              >
                <input type="hidden" name="pedidoId" value={pedidoId} />
                <input type="hidden" name="parcelaId" value={p.id} />
              </ActionForm>
            ) : null}
            {p.historico.length > 0 ? (
              <details>
                <summary className="cursor-pointer text-sm text-muted-foreground">
                  Histórico ({p.historico.length})
                </summary>
                <ul className="mt-1 grid gap-1 text-sm">
                  {p.historico.map((h) => (
                    <li key={h.id}>
                      {formatDateTime(h.createdAt)} · {h.autor.name}:{" "}
                      {h.de ? `${STATUS_PARCELA_LABEL[h.de]} → ` : ""}
                      {STATUS_PARCELA_LABEL[h.para]}
                      {h.observacao ? ` (${h.observacao})` : ""}
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </li>
        ))}
      </ol>
    </div>
  );
}
