import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { PageHeader } from "@/components/app-shell";
import {
  CheckboxField,
  SelectField,
  StatusBadge,
  TextAreaField,
  TextField,
} from "@/components/fields";
import { requireRole } from "@/server/auth/session";
import { getSubsegmentoForOwners, TIPO_LABEL, type TipoPergunta } from "@/server/catalog/catalog";
import {
  createPerguntaAction,
  movePerguntaAction,
  togglePerguntaAction,
  updatePerguntaAction,
} from "../../actions";

export const metadata: Metadata = {
  title: "Perguntas do subsegmento | Donos | Reforma Rápida Brasil",
};

const TIPO_OPTIONS = (Object.keys(TIPO_LABEL) as TipoPergunta[]).map((value) => ({
  value,
  label: TIPO_LABEL[value],
}));

function PerguntaFields({
  idPrefix,
  texto,
  tipo,
  obrigatoria,
  opcoes,
}: {
  idPrefix: string;
  texto?: string;
  tipo?: string;
  obrigatoria?: boolean;
  opcoes?: string[];
}) {
  return (
    <>
      <TextField
        name="texto"
        label="Pergunta"
        defaultValue={texto}
        required
        maxLength={200}
        id={`${idPrefix}-texto`}
        placeholder="Ex.: Qual o tamanho da parede, em metros?"
      />
      <SelectField
        name="tipo"
        label="Tipo de resposta"
        options={TIPO_OPTIONS}
        defaultValue={tipo ?? "texto_curto"}
        id={`${idPrefix}-tipo`}
      />
      <TextAreaField
        name="opcoes"
        label="Opções (só para “Escolher uma opção”, uma por linha)"
        defaultValue={opcoes?.join("\n")}
        maxLength={1500}
        id={`${idPrefix}-opcoes`}
      />
      <CheckboxField
        name="obrigatoria"
        label="Resposta obrigatória"
        defaultChecked={obrigatoria}
        id={`${idPrefix}-obrigatoria`}
      />
    </>
  );
}

export default async function SubsegmentoPerguntasPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await requireRole("dono");
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) notFound();
  const sub = await getSubsegmentoForOwners(id);
  if (!sub) notFound();

  return (
    <>
      <Link
        href="/donos/segmentos"
        className="mb-3 inline-block text-sm underline underline-offset-4"
      >
        ← Voltar para segmentos
      </Link>
      <PageHeader
        title={`Perguntas: ${sub.nome}`}
        description={`${sub.segmento.nome} › ${sub.nome}. O cliente responde estas perguntas ao pedir orçamento, junto com cidade, bairro, descrição, fotos e prazo.`}
      />
      {!sub.ativo || !sub.segmento.ativo ? (
        <p className="mb-4 text-sm text-muted-foreground">
          Este subsegmento está desativado (ou o segmento dele): não aparece para os clientes.
        </p>
      ) : null}

      {sub.perguntas.length === 0 ? (
        <p className="mb-4 text-muted-foreground">Nenhuma pergunta ainda.</p>
      ) : null}
      <ol className="mb-6 grid gap-3">
        {sub.perguntas.map((p, index) => (
          <li key={p.id} className="rounded-lg border p-4" data-testid="pergunta">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="flex flex-wrap items-center gap-2 font-medium">
                  {index + 1}. {p.texto}{" "}
                  <StatusBadge active={p.ativa} labels={["Ativa", "Inativa"]} />
                </p>
                <p className="text-sm text-muted-foreground">
                  {TIPO_LABEL[p.tipo]}
                  {p.obrigatoria ? " · obrigatória" : " · opcional"}
                  {p.opcoes.length > 0 ? ` · ${p.opcoes.join(", ")}` : ""}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {(["up", "down"] as const).map((direction) => (
                  <ActionForm
                    key={direction}
                    action={movePerguntaAction}
                    submitLabel={direction === "up" ? "↑" : "↓"}
                    pendingLabel="..."
                    buttonVariant="outline"
                    buttonClassName="min-h-9 h-9 w-9 px-0"
                  >
                    <input type="hidden" name="id" value={p.id} />
                    <input type="hidden" name="subsegmentoId" value={sub.id} />
                    <input type="hidden" name="direction" value={direction} />
                    <span className="sr-only">
                      {direction === "up" ? "Subir" : "Descer"} pergunta
                    </span>
                  </ActionForm>
                ))}
                <ActionForm
                  action={togglePerguntaAction}
                  submitLabel={p.ativa ? "Desativar" : "Reativar"}
                  buttonVariant="outline"
                >
                  <input type="hidden" name="id" value={p.id} />
                  <input type="hidden" name="subsegmentoId" value={sub.id} />
                  <input type="hidden" name="ativa" value={p.ativa ? "false" : "true"} />
                </ActionForm>
              </div>
            </div>
            <details className="mt-2">
              <summary className="cursor-pointer text-sm underline underline-offset-4">
                Editar pergunta
              </summary>
              <ActionForm
                action={updatePerguntaAction}
                submitLabel="Salvar"
                successMessage="Pergunta salva."
                className="mt-3"
              >
                <input type="hidden" name="id" value={p.id} />
                <input type="hidden" name="subsegmentoId" value={sub.id} />
                <PerguntaFields
                  idPrefix={`pergunta-${p.id}`}
                  texto={p.texto}
                  tipo={p.tipo}
                  obrigatoria={p.obrigatoria}
                  opcoes={p.opcoes}
                />
              </ActionForm>
            </details>
          </li>
        ))}
      </ol>

      <section className="rounded-lg border p-4">
        <h2 className="mb-3 text-lg font-semibold">Nova pergunta</h2>
        <ActionForm
          action={createPerguntaAction}
          submitLabel="Adicionar pergunta"
          resetOnSuccess
          successMessage="Pergunta adicionada."
        >
          <input type="hidden" name="subsegmentoId" value={sub.id} />
          <PerguntaFields idPrefix="nova-pergunta" />
        </ActionForm>
      </section>
    </>
  );
}
