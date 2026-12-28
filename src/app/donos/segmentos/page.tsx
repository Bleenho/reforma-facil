import type { Metadata } from "next";
import { EmptyState } from "@/components/empty-state";
import { Layers } from "lucide-react";
import Link from "next/link";
import { ActionForm } from "@/components/action-form";
import { PageHeader } from "@/components/app-shell";
import { StatusBadge, TextField } from "@/components/fields";
import { requireRole } from "@/server/auth/session";
import { listCatalogForOwners } from "@/server/catalog/catalog";
import {
  createSegmentoAction,
  createSubsegmentoAction,
  moveSegmentoAction,
  moveSubsegmentoAction,
  toggleAprovacaoEtapaAction,
  toggleSegmentoAction,
  toggleSubsegmentoAction,
  updateSegmentoAction,
  updateSubsegmentoAction,
} from "./actions";

export const metadata: Metadata = { title: "Segmentos | Donos | De Forma Rápida" };

function MoveButtons({
  id,
  action,
  label,
}: {
  id: number;
  action: typeof moveSegmentoAction;
  label: string;
}) {
  return (
    <div className="flex gap-1">
      {(["up", "down"] as const).map((direction) => (
        <ActionForm
          key={direction}
          action={action}
          submitLabel={direction === "up" ? "↑" : "↓"}
          pendingLabel="..."
          buttonVariant="outline"
          buttonClassName="min-h-9 h-9 w-9 px-0"
        >
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="direction" value={direction} />
          <span className="sr-only">
            {direction === "up" ? "Subir" : "Descer"} {label}
          </span>
        </ActionForm>
      ))}
    </div>
  );
}

function NomeDescricaoFields({
  nome,
  descricao,
  idPrefix,
}: {
  nome?: string;
  descricao?: string | null;
  idPrefix: string;
}) {
  return (
    <>
      <TextField
        name="nome"
        label="Nome"
        defaultValue={nome}
        required
        maxLength={80}
        id={`${idPrefix}-nome`}
      />
      <TextField
        name="descricao"
        label="Descrição ou palavras-chave (opcional)"
        defaultValue={descricao}
        maxLength={300}
        id={`${idPrefix}-descricao`}
      />
    </>
  );
}

export default async function SegmentosPage() {
  await requireRole("dono");
  const segmentos = await listCatalogForOwners();

  return (
    <>
      <PageHeader
        title="Segmentos"
        description="Os clientes escolhem um segmento e um subsegmento ao pedir orçamento. Nada é excluído: desative o que não quiser mais mostrar."
      />

      <details className="mb-6 panel">
        <summary className="cursor-pointer text-base font-semibold">Novo segmento</summary>
        <ActionForm
          action={createSegmentoAction}
          submitLabel="Criar segmento"
          resetOnSuccess
          successMessage="Segmento criado."
          className="mt-4"
        >
          <NomeDescricaoFields idPrefix="novo-segmento" />
        </ActionForm>
      </details>

      {segmentos.length === 0 ? (
        <EmptyState icon={Layers} title="Nenhum segmento cadastrado." />
      ) : null}

      <ul className="grid gap-4">
        {segmentos.map((segmento) => (
          <li key={segmento.id} className="panel" data-testid="segmento">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="flex flex-wrap items-center gap-2 text-lg font-bold">
                  {segmento.nome} <StatusBadge active={segmento.ativo} />
                </h2>
                {segmento.descricao ? (
                  <p className="text-sm text-muted-foreground">{segmento.descricao}</p>
                ) : null}
                {!segmento.ativo ? (
                  <p className="text-sm text-muted-foreground">
                    Segmento desativado: os subsegmentos dele também não aparecem para clientes e
                    prestadores.
                  </p>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <MoveButtons id={segmento.id} action={moveSegmentoAction} label={segmento.nome} />
                <ActionForm
                  action={toggleSegmentoAction}
                  submitLabel={segmento.ativo ? "Desativar" : "Reativar"}
                  buttonVariant="outline"
                  confirmMessage={
                    segmento.ativo ? `Desativar o segmento ${segmento.nome}?` : undefined
                  }
                >
                  <input type="hidden" name="id" value={segmento.id} />
                  <input type="hidden" name="ativo" value={segmento.ativo ? "false" : "true"} />
                </ActionForm>
              </div>
            </div>

            <details className="mt-3">
              <summary className="cursor-pointer text-sm font-semibold text-brand hover:underline underline-offset-4">
                Editar segmento
              </summary>
              <ActionForm
                action={updateSegmentoAction}
                submitLabel="Salvar"
                successMessage="Segmento salvo."
                className="mt-3"
              >
                <input type="hidden" name="id" value={segmento.id} />
                <NomeDescricaoFields
                  idPrefix={`segmento-${segmento.id}`}
                  nome={segmento.nome}
                  descricao={segmento.descricao}
                />
              </ActionForm>
            </details>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-md bg-muted/40 p-3">
              <p className="min-w-0 text-sm">
                <span className="font-medium">Aprovação do cliente para liberar parcelas:</span>{" "}
                {segmento.exigeAprovacaoEtapa
                  ? "exigida (a parcela só é liberada depois que o cliente aprova a etapa da obra)"
                  : "não exigida (o prestador libera a parcela)"}
                . Vale para os negócios novos.
              </p>
              <ActionForm
                action={toggleAprovacaoEtapaAction}
                submitLabel={segmento.exigeAprovacaoEtapa ? "Não exigir" : "Exigir aprovação"}
                buttonVariant="outline"
              >
                <input type="hidden" name="id" value={segmento.id} />
                <input
                  type="hidden"
                  name="exige"
                  value={segmento.exigeAprovacaoEtapa ? "false" : "true"}
                />
              </ActionForm>
            </div>

            <h3 className="mt-4 mb-2 font-medium">Subsegmentos</h3>
            {segmento.subsegmentos.length === 0 ? (
              <p className="text-sm text-muted-foreground">Sem subsegmentos.</p>
            ) : null}
            <ul className="grid gap-2">
              {segmento.subsegmentos.map((sub) => (
                <li key={sub.id} className="rounded-md bg-muted/40 p-3" data-testid="subsegmento">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="flex flex-wrap items-center gap-2 font-medium">
                        {sub.nome} <StatusBadge active={sub.ativo} />
                      </p>
                      {sub.descricao ? (
                        <p className="text-sm text-muted-foreground">{sub.descricao}</p>
                      ) : null}
                      <Link
                        href={`/donos/segmentos/subsegmentos/${sub.id}`}
                        className="text-sm underline underline-offset-4"
                      >
                        Perguntas ({sub._count.perguntas})
                      </Link>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <MoveButtons id={sub.id} action={moveSubsegmentoAction} label={sub.nome} />
                      <ActionForm
                        action={toggleSubsegmentoAction}
                        submitLabel={sub.ativo ? "Desativar" : "Reativar"}
                        buttonVariant="outline"
                        confirmMessage={
                          sub.ativo ? `Desativar o subsegmento ${sub.nome}?` : undefined
                        }
                      >
                        <input type="hidden" name="id" value={sub.id} />
                        <input type="hidden" name="ativo" value={sub.ativo ? "false" : "true"} />
                      </ActionForm>
                    </div>
                  </div>
                  <details className="mt-2">
                    <summary className="cursor-pointer text-sm font-semibold text-brand hover:underline underline-offset-4">
                      Editar subsegmento
                    </summary>
                    <ActionForm
                      action={updateSubsegmentoAction}
                      submitLabel="Salvar"
                      successMessage="Subsegmento salvo."
                      className="mt-3"
                    >
                      <input type="hidden" name="id" value={sub.id} />
                      <NomeDescricaoFields
                        idPrefix={`sub-${sub.id}`}
                        nome={sub.nome}
                        descricao={sub.descricao}
                      />
                    </ActionForm>
                  </details>
                </li>
              ))}
            </ul>

            <details className="mt-3">
              <summary className="cursor-pointer text-sm font-medium underline underline-offset-4">
                Novo subsegmento em {segmento.nome}
              </summary>
              <ActionForm
                action={createSubsegmentoAction}
                submitLabel="Criar subsegmento"
                resetOnSuccess
                successMessage="Subsegmento criado."
                className="mt-3"
              >
                <input type="hidden" name="segmentoId" value={segmento.id} />
                <NomeDescricaoFields idPrefix={`novo-sub-${segmento.id}`} />
              </ActionForm>
            </details>
          </li>
        ))}
      </ul>
    </>
  );
}
