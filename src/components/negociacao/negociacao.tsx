import {
  aceitarOrcamentoAction,
  cancelarServicoAction,
  cancelarVisitaAction,
  confirmarConclusaoAction,
  contrapropostaAction,
  enviarOrcamentoAction,
  marcarFeitoAction,
  proporVisitaAction,
  recusarOrcamentoAction,
  remarcarServicoAction,
  responderContrapropostaAction,
  responderVisitaAction,
} from "@/app/negociacao-actions";
import { ActionForm } from "@/components/action-form";
import { TextAreaField, TextField } from "@/components/fields";
import { formatDate, formatDateTime, toDateInput } from "@/lib/dates";
import { formatBRL } from "@/lib/money";
import type { SessionUser } from "@/server/auth/session";
import { pedidoContexto } from "@/server/orcamento/contexto";
import { listEtapas } from "@/server/orcamento/etapas";
import { getNegocio } from "@/server/orcamento/negocio";
import { listOrcamentos } from "@/server/orcamento/orcamentos";
import { listParcelas } from "@/server/orcamento/parcelas";
import { visitaAtiva } from "@/server/orcamento/visitas";
import { DatasField } from "./datas-field";
import { EtapasDaObra } from "./etapas";
import { FotosConclusao } from "./fotos-conclusao";
import { Parcelas } from "./parcelas";
import { PlanoPagamentoField } from "./plano-pagamento-field";
import { PlanoPagamentoView } from "./plano-pagamento-view";

const SITUACAO_ORCAMENTO: Record<string, string> = {
  enviado: "Aguardando o cliente",
  em_negociacao: "Em negociação",
  aceito: "Aceito",
  recusado: "Recusado",
  expirado: "Vencido",
  substituido: "Substituído por outro",
};

function DateRadios({ name, datas }: { name: string; datas: Date[] }) {
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1 text-sm font-medium">Escolha a data</legend>
      {datas.map((d, i) => (
        <label key={d.toISOString()} className="option-chip">
          <input
            type="radio"
            name={name}
            value={toDateInput(d)}
            required
            defaultChecked={i === 0}
            className="size-5 accent-primary"
          />
          {formatDate(d)}
        </label>
      ))}
    </fieldset>
  );
}

/**
 * Visita técnica, orçamentos, negociação e fechamento do pedido. Mostra a
 * cada perfil só as ações que cabem a ele (as actions conferem de novo no servidor).
 */
export async function Negociacao({ user, pedidoId }: { user: SessionUser; pedidoId: number }) {
  const ctx = await pedidoContexto(user, pedidoId);
  if (!ctx || (!ctx.isCliente && !ctx.isPrestador && !ctx.isDono)) return null;
  const { pedido, isCliente, isPrestador } = ctx;
  if (!pedido.prestadorId && pedido.status !== "cancelado") return null;

  const [visita, orcamentos, negocio, negocioParcelas, etapas] = await Promise.all([
    visitaAtiva(pedidoId, pedido.prestadorId),
    listOrcamentos(pedidoId),
    getNegocio(pedidoId),
    listParcelas(user, pedidoId),
    listEtapas(user, pedidoId),
  ]);
  // Parcelas da entrada e do meio ainda não pagas: concluir o serviço só avisa, não bloqueia.
  const abertas = (negocioParcelas?.parcelas ?? []).filter(
    (p) => p.tipo !== "conclusao" && p.status !== "paga",
  );
  const totalAberto = abertas.reduce((soma, p) => soma + p.valorCentavos, 0);
  const avisoAberto = abertas.length ? `Há parcelas em aberto (${formatBRL(totalAberto)}).` : null;
  // O prestador só vê os orçamentos dele (um anterior pode ter sido de outro).
  const visiveis = isPrestador
    ? orcamentos.filter((o) => o.prestadorId === pedido.prestadorId)
    : orcamentos;
  const ativo =
    visiveis.find((o) => o.situacao === "enviado" || o.situacao === "em_negociacao") ?? null;
  const rodadaPendente = ativo?.rodadas.find((r) => r.situacao === "pendente") ?? null;
  const antesDoOrcamento = ["pego", "visita_marcada"].includes(pedido.status);
  const podeOrcar =
    isPrestador && ["pego", "visita_marcada", "orcado", "em_negociacao"].includes(pedido.status);
  const hidden = (extra: Record<string, string | number>) =>
    Object.entries({ pedidoId, ...extra }).map(([k, v]) => (
      <input key={k} type="hidden" name={k} value={v} />
    ));

  return (
    <section
      aria-labelledby="titulo-negociacao"
      className="grid gap-4 panel"
      data-testid="negociacao"
    >
      <h2 id="titulo-negociacao" className="text-lg font-bold">
        Orçamento
      </h2>

      {/* Negócio fechado */}
      {negocio ? (
        <div
          className="grid gap-3 rounded-xl border border-success/40 bg-success/10 p-4"
          data-testid="negocio"
        >
          <p className="font-semibold">
            {negocio.situacao === "concluido"
              ? "Serviço concluído"
              : negocio.situacao === "cancelado"
                ? "Serviço cancelado"
                : "Negócio fechado"}
          </p>
          <p>
            {formatBRL(negocio.valorCentavos)} · serviço em {formatDate(negocio.dataServico)}
          </p>
          {negocio.situacao === "agendado" && negocio.feitoPeloPrestadorEm ? (
            <p className="text-sm">
              O prestador marcou como feito em {formatDateTime(negocio.feitoPeloPrestadorEm)}.
            </p>
          ) : null}
          {negocioParcelas ? (
            <Parcelas negocio={negocioParcelas} pedidoId={pedidoId} isPrestador={isPrestador} />
          ) : null}
          {negocioParcelas && etapas ? (
            <EtapasDaObra
              etapas={etapas}
              pedidoId={pedidoId}
              negocio={{ ...negocioParcelas, situacao: negocio.situacao }}
              isCliente={isCliente}
              isPrestador={isPrestador}
            />
          ) : null}
          {avisoAberto && negocio.situacao === "agendado" && (isPrestador || isCliente) ? (
            <p className="rounded-md bg-muted/60 p-2 text-sm" data-testid="aviso-parcelas-abertas">
              {avisoAberto} Você pode concluir o serviço mesmo assim, mas combine o pagamento.
            </p>
          ) : null}
          {negocio.situacao === "agendado" && isPrestador ? (
            <FotosConclusao pedidoId={pedidoId} />
          ) : null}
          {negocio.situacao === "agendado" && isPrestador && !negocio.feitoPeloPrestadorEm ? (
            <ActionForm
              action={marcarFeitoAction}
              submitLabel="Marcar serviço como feito"
              confirmMessage={
                avisoAberto
                  ? `${avisoAberto} Marcar o serviço como feito mesmo assim?`
                  : "Confirmar que o serviço foi feito?"
              }
            >
              {hidden({ negocioId: negocio.id })}
            </ActionForm>
          ) : null}
          {negocio.situacao === "agendado" && isCliente && negocio.feitoPeloPrestadorEm ? (
            <ActionForm
              action={confirmarConclusaoAction}
              submitLabel="Confirmar que o serviço foi concluído"
              confirmMessage={
                avisoAberto ? `${avisoAberto} Confirmar a conclusão mesmo assim?` : undefined
              }
            >
              {hidden({ negocioId: negocio.id })}
            </ActionForm>
          ) : null}
          {negocio.situacao === "agendado" && (isCliente || isPrestador) ? (
            <details>
              <summary className="cursor-pointer text-sm font-semibold text-brand hover:underline underline-offset-4">
                Remarcar ou cancelar o serviço
              </summary>
              <div className="mt-3 grid gap-4">
                <ActionForm
                  action={remarcarServicoAction}
                  submitLabel="Remarcar"
                  buttonVariant="outline"
                >
                  {hidden({ negocioId: negocio.id })}
                  <TextField
                    name="data"
                    label="Nova data"
                    type="date"
                    required
                    id={`remarcar-${negocio.id}`}
                  />
                  <TextField
                    name="motivo"
                    label="Motivo (opcional)"
                    maxLength={200}
                    id={`remarcar-motivo-${negocio.id}`}
                  />
                </ActionForm>
                <ActionForm
                  action={cancelarServicoAction}
                  submitLabel="Cancelar o serviço"
                  buttonVariant="destructive"
                  confirmMessage="Cancelar o serviço combinado? O pedido fica cancelado."
                >
                  {hidden({ negocioId: negocio.id })}
                  <TextField
                    name="motivo"
                    label="Motivo (opcional)"
                    maxLength={200}
                    id={`cancelar-motivo-${negocio.id}`}
                  />
                </ActionForm>
              </div>
            </details>
          ) : null}
        </div>
      ) : null}

      {/* Visita técnica */}
      {antesDoOrcamento ? (
        <div className="grid gap-3" data-testid="visita">
          <h3 className="font-medium">Visita técnica (opcional)</h3>
          {visita ? (
            <div className="grid gap-2 rounded-xl bg-muted/60 p-3">
              <p>
                {visita.situacao === "confirmada"
                  ? "Visita marcada para "
                  : "Visita proposta para "}
                <strong>{formatDateTime(visita.dataHora)}</strong>
                {visita.situacao === "proposta"
                  ? ` (proposta por ${visita.propostaPor.name})`
                  : null}
              </p>
              {visita.situacao === "proposta" &&
              visita.propostaPorId !== user.id &&
              (isCliente || isPrestador) ? (
                <div className="flex flex-wrap gap-2">
                  <ActionForm action={responderVisitaAction} submitLabel="Confirmar visita">
                    {hidden({ visitaId: visita.id, aceitar: "sim" })}
                  </ActionForm>
                  <ActionForm
                    action={responderVisitaAction}
                    submitLabel="Não posso nesse horário"
                    buttonVariant="outline"
                  >
                    {hidden({ visitaId: visita.id, aceitar: "nao" })}
                  </ActionForm>
                </div>
              ) : null}
              {isCliente || isPrestador ? (
                <ActionForm
                  action={cancelarVisitaAction}
                  submitLabel="Cancelar visita"
                  buttonVariant="ghost"
                  confirmMessage="Cancelar a visita?"
                >
                  {hidden({ visitaId: visita.id })}
                </ActionForm>
              ) : null}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {isPrestador
                ? "Se precisar ver o local antes, proponha uma visita. Se não, mande o orçamento direto."
                : "Nenhuma visita combinada."}
            </p>
          )}
          {isPrestador || (isCliente && visita) ? (
            <details>
              <summary className="cursor-pointer text-sm font-semibold text-brand hover:underline underline-offset-4">
                {visita ? "Sugerir outro horário" : "Propor visita"}
              </summary>
              <ActionForm
                action={proporVisitaAction}
                submitLabel={visita ? "Sugerir horário" : "Propor visita"}
                className="mt-3"
              >
                {hidden({})}
                <TextField
                  name="dataHora"
                  label="Data e horário"
                  type="datetime-local"
                  required
                  id="visita-data"
                />
              </ActionForm>
            </details>
          ) : null}
        </div>
      ) : null}

      {/* Orçamentos */}
      {visiveis.length === 0 && !negocio ? (
        <p className="text-sm text-muted-foreground">
          {isPrestador
            ? "Você ainda não mandou orçamento."
            : "O prestador ainda não mandou o orçamento."}
        </p>
      ) : null}
      <ul className="grid gap-3">
        {visiveis.map((o) => (
          <li key={o.id} className="grid gap-2 panel" data-testid="orcamento">
            <p className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-display text-2xl font-extrabold text-brand">
                {formatBRL(o.valorCentavos)}
              </span>
              <span className="rounded-full bg-muted px-2 py-0.5 text-sm">
                {SITUACAO_ORCAMENTO[o.situacao]}
              </span>
            </p>
            <p className="text-sm">Datas possíveis: {o.datas.map(formatDate).join(" · ")}</p>
            <PlanoPagamentoView parcelas={o.plano} valorCentavos={o.valorCentavos} />
            {o.observacao ? (
              <p className="whitespace-pre-wrap break-words text-sm">{o.observacao}</p>
            ) : null}
            <p className="text-xs text-muted-foreground">
              Enviado em {formatDateTime(o.createdAt)} por {o.prestador.user.name} · vale até{" "}
              {formatDate(o.validoAte)}
            </p>
            {o.rodadas.map((r) => (
              <div key={r.id} className="rounded-xl bg-muted/60 p-2 text-sm" data-testid="rodada">
                <p>
                  Contraproposta do cliente:
                  {r.valorCentavos !== null ? ` valor ${formatBRL(r.valorCentavos)}` : ""}
                  {r.datas.length ? ` · datas ${r.datas.map(formatDate).join(", ")}` : ""}
                  {" · "}
                  <strong>
                    {r.situacao === "pendente"
                      ? "aguardando o prestador"
                      : r.situacao === "aceita"
                        ? "aceita"
                        : "recusada"}
                  </strong>
                </p>
                {r.mensagem ? (
                  <p className="whitespace-pre-wrap break-words">“{r.mensagem}”</p>
                ) : null}
                {r.plano.length > 0 ? (
                  <PlanoPagamentoView
                    parcelas={r.plano}
                    valorCentavos={r.valorCentavos ?? o.valorCentavos}
                  />
                ) : null}
              </div>
            ))}
          </li>
        ))}
      </ul>

      {/* Ações do cliente sobre o orçamento ativo */}
      {isCliente && ativo && !rodadaPendente ? (
        <div className="grid gap-4 card-tone rounded-2xl border p-4">
          <h3 className="font-medium">O que você quer fazer?</h3>
          <ActionForm
            action={aceitarOrcamentoAction}
            submitLabel={`Aceitar ${formatBRL(ativo.valorCentavos)}`}
            buttonClassName="h-12 text-base"
          >
            {hidden({ orcamentoId: ativo.id })}
            <DateRadios name="data" datas={ativo.datas} />
          </ActionForm>
          <details>
            <summary className="cursor-pointer text-sm font-semibold text-brand hover:underline underline-offset-4">
              Sugerir outras datas ou outro valor
            </summary>
            <ActionForm
              action={contrapropostaAction}
              submitLabel="Enviar contraproposta"
              buttonVariant="outline"
              className="mt-3"
            >
              {hidden({ orcamentoId: ativo.id })}
              <TextField
                name="valor"
                label="Valor que você propõe (opcional)"
                inputMode="decimal"
                maxLength={20}
                placeholder="1.200,00"
                id="contra-valor"
              />
              <DatasField name="datas" label="Outras datas (opcional)" />
              <PlanoPagamentoField
                name="plano"
                valorInputId="contra-valor"
                valorBaseCentavos={ativo.valorCentavos}
              />
              <TextAreaField
                name="mensagem"
                label="Mensagem (opcional)"
                maxLength={500}
                rows={2}
                id="contra-mensagem"
              />
            </ActionForm>
          </details>
          <details>
            <summary className="cursor-pointer text-sm font-semibold text-brand hover:underline underline-offset-4">
              Recusar o orçamento
            </summary>
            <ActionForm
              action={recusarOrcamentoAction}
              submitLabel="Recusar de vez"
              buttonVariant="destructive"
              confirmMessage="Recusar este orçamento? A negociação com este prestador acaba e o pedido volta para a fila."
              className="mt-3"
            >
              {hidden({ orcamentoId: ativo.id })}
              <TextField
                name="motivo"
                label="Motivo (opcional)"
                maxLength={200}
                id="recusar-motivo"
              />
            </ActionForm>
          </details>
        </div>
      ) : null}
      {isCliente && rodadaPendente ? (
        <p className="text-sm">Sua contraproposta foi enviada. Aguarde a resposta do prestador.</p>
      ) : null}

      {/* Prestador responde à contraproposta */}
      {isPrestador && ativo && rodadaPendente ? (
        <div className="grid gap-3 card-tone rounded-2xl border p-4">
          <h3 className="font-medium">Responder à contraproposta</h3>
          <ActionForm
            action={responderContrapropostaAction}
            submitLabel={`Aceitar ${formatBRL(rodadaPendente.valorCentavos ?? ativo.valorCentavos)}`}
          >
            {hidden({ rodadaId: rodadaPendente.id, aceitar: "sim" })}
            <DateRadios
              name="data"
              datas={rodadaPendente.datas.length ? rodadaPendente.datas : ativo.datas}
            />
          </ActionForm>
          <ActionForm
            action={responderContrapropostaAction}
            submitLabel="Recusar (vale o orçamento original)"
            buttonVariant="outline"
          >
            {hidden({ rodadaId: rodadaPendente.id, aceitar: "nao" })}
          </ActionForm>
        </div>
      ) : null}

      {/* Prestador envia (ou reenvia) orçamento */}
      {podeOrcar ? (
        <details open={visiveis.length === 0}>
          <summary className="cursor-pointer font-medium underline underline-offset-4">
            {visiveis.length === 0
              ? "Enviar orçamento"
              : "Enviar novo orçamento (substitui o atual)"}
          </summary>
          <ActionForm
            action={enviarOrcamentoAction}
            submitLabel="Enviar orçamento"
            className="mt-3"
          >
            {hidden({})}
            <TextField
              name="valor"
              label="Valor (R$)"
              inputMode="decimal"
              required
              maxLength={20}
              placeholder="1.500,00"
              id="orc-valor"
            />
            <DatasField name="datas" label="Datas em que você pode fazer" required />
            <PlanoPagamentoField name="plano" valorInputId="orc-valor" />
            <TextAreaField
              name="observacao"
              label="Observação (opcional)"
              maxLength={1000}
              rows={3}
              id="orc-obs"
              hint="Ex.: material incluso, duração do serviço."
            />
            <TextField
              name="validadeDias"
              label="Vale por quantos dias"
              type="number"
              defaultValue={7}
              id="orc-validade"
            />
          </ActionForm>
        </details>
      ) : null}
    </section>
  );
}
