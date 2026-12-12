import {
  aprovarEtapaAction,
  pedirAjusteEtapaAction,
  reenviarEtapaAction,
} from "@/app/negociacao-actions";
import { ActionForm } from "@/components/action-form";
import { TextField } from "@/components/fields";
import { formatDateTime } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import type { listEtapas } from "@/server/orcamento/etapas";
import { TIPO_LABEL } from "@/server/orcamento/plano";
import { AdicionarFotosEtapa } from "./adicionar-fotos-etapa";
import { EnviarEtapaForm } from "./enviar-etapa-form";

type Etapas = NonNullable<Awaited<ReturnType<typeof listEtapas>>>;

const SITUACAO: Record<Etapas[number]["situacao"], string> = {
  enviada: "Aguardando o cliente",
  aprovada: "Aprovada",
  ajuste_pedido: "Ajuste pedido",
};

/**
 * Etapas da obra com fotos privadas (servidas por /api/fotos, que confere o papel
 * e o vínculo com o pedido). O cliente aprova ou pede ajuste com motivo; o prestador
 * envia etapas e devolve as que precisam de ajuste.
 */
export function EtapasDaObra({
  etapas,
  pedidoId,
  negocio,
  isCliente,
  isPrestador,
}: {
  etapas: Etapas;
  pedidoId: number;
  negocio: {
    id: number;
    situacao: string;
    exigeAprovacaoEtapa: boolean;
    parcelas: {
      id: number;
      ordem: number;
      tipo: "entrada" | "intermediaria" | "conclusao";
      valorCentavos: number;
      status: string;
    }[];
  };
  isCliente: boolean;
  isPrestador: boolean;
}) {
  const podeEnviar = isPrestador && negocio.situacao === "agendado";
  if (etapas.length === 0 && !podeEnviar) return null;
  const parcelasAbertas = negocio.parcelas
    .filter((p) => p.status !== "paga")
    .map((p) => ({
      id: p.id,
      rotulo: `${p.ordem}ª · ${TIPO_LABEL[p.tipo]} · ${formatBRL(p.valorCentavos)}`,
    }));
  const hidden = (extra: Record<string, string | number>) =>
    Object.entries({ pedidoId, ...extra }).map(([k, v]) => (
      <input key={k} type="hidden" name={k} value={v} />
    ));

  return (
    <div className="grid gap-3" data-testid="etapas">
      <p className="font-medium">Etapas da obra</p>
      {negocio.exigeAprovacaoEtapa ? (
        <p className="text-sm text-muted-foreground">
          Neste serviço a parcela ligada à etapa é liberada quando o cliente aprova.
        </p>
      ) : null}
      <ul className="grid gap-2">
        {etapas.map((e) => (
          <li key={e.id} className="grid gap-2 rounded-xl bg-background/60 p-3" data-testid="etapa">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-medium break-words">{e.descricao}</span>
              <span className="rounded-full bg-muted px-2 py-0.5 text-sm">
                {SITUACAO[e.situacao]}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">
              Enviada em {formatDateTime(e.createdAt)}
              {e.parcela
                ? ` · parcela ${e.parcela.ordem} (${TIPO_LABEL[e.parcela.tipo]}, ${formatBRL(e.parcela.valorCentavos)})`
                : ""}
            </p>
            {e.fotos.length > 0 ? (
              <ul className="grid grid-cols-3 gap-2">
                {e.fotos.map((f, i) => (
                  <li key={f.id}>
                    <a href={`/api/fotos/${f.id}`} target="_blank" rel="noopener noreferrer">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`/api/fotos/${f.id}`}
                        alt={`Foto ${i + 1} da etapa`}
                        loading="lazy"
                        className="aspect-square w-full rounded-lg border object-cover"
                        data-testid="foto-etapa"
                      />
                    </a>
                  </li>
                ))}
              </ul>
            ) : null}
            {e.situacao === "ajuste_pedido" && e.motivo ? (
              <p className="rounded-md bg-muted/60 p-2 text-sm break-words">
                Ajuste pedido pelo cliente: “{e.motivo}”
              </p>
            ) : null}
            {isCliente && e.situacao === "enviada" ? (
              <div className="grid gap-3">
                <ActionForm action={aprovarEtapaAction} submitLabel="Aprovar etapa">
                  {hidden({ etapaId: e.id })}
                </ActionForm>
                <details>
                  <summary className="cursor-pointer text-sm font-semibold text-brand hover:underline underline-offset-4">
                    Pedir ajuste
                  </summary>
                  <ActionForm
                    action={pedirAjusteEtapaAction}
                    submitLabel="Pedir ajuste"
                    buttonVariant="outline"
                    className="mt-3"
                  >
                    {hidden({ etapaId: e.id })}
                    <TextField
                      name="motivo"
                      label="O que precisa ser ajustado?"
                      required
                      maxLength={500}
                      id={`ajuste-${e.id}`}
                    />
                  </ActionForm>
                </details>
              </div>
            ) : null}
            {isPrestador && e.situacao === "ajuste_pedido" ? (
              <div className="grid gap-3">
                <AdicionarFotosEtapa pedidoId={pedidoId} etapaId={e.id} />
                <ActionForm
                  action={reenviarEtapaAction}
                  submitLabel="Reenviar etapa ao cliente"
                  buttonVariant="outline"
                >
                  {hidden({ etapaId: e.id })}
                </ActionForm>
              </div>
            ) : null}
          </li>
        ))}
      </ul>
      {podeEnviar ? (
        <details open={etapas.length === 0}>
          <summary className="cursor-pointer text-sm font-semibold text-brand hover:underline underline-offset-4">
            Enviar uma etapa para aprovação
          </summary>
          <div className="mt-3">
            <EnviarEtapaForm
              pedidoId={pedidoId}
              negocioId={negocio.id}
              parcelas={parcelasAbertas}
            />
          </div>
        </details>
      ) : null}
    </div>
  );
}
