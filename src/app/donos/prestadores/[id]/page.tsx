import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { PageHeader } from "@/components/app-shell";
import { SelectField, StatusBadge, TextField } from "@/components/fields";
import { UFS } from "@/lib/br";
import { requireRole } from "@/server/auth/session";
import { listActiveCatalog } from "@/server/catalog/catalog";
import { conviteStatus, latestInvite } from "@/server/prestadores/convites";
import { getPrestador } from "@/server/prestadores/prestadores";
import { getPrisma } from "@/lib/db/prisma";
import { pedidosDoPrestador } from "@/server/donos/pedidos";
import { STATUS_LABEL } from "@/server/pedidos/labels";
import { AvaliacaoResumoDonos } from "./avaliacoes";
import {
  addCidadeAction,
  removeCidadeAction,
  togglePrestadorAction,
  updatePrestadorAction,
} from "../actions";
import { InvitePanel } from "../invite-panel";
import { PrestadorFields } from "../prestador-fields";

export const metadata: Metadata = { title: "Prestador | Donos | Reforma Rápida Brasil" };

export default async function PrestadorPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ novo?: string }>;
}) {
  await requireRole("dono");
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) notFound();
  const prestador = await getPrestador(id);
  if (!prestador) notFound();
  const isNew = (await searchParams).novo === "1";

  const [active, invite, pedidos] = await Promise.all([
    listActiveCatalog(),
    latestInvite(id),
    pedidosDoPrestador(id),
  ]);
  // Subsegmentos já ligados que ficaram inativos aparecem marcados, para não sumirem sem aviso.
  const linkedIds = prestador.subsegmentos.map((s) => s.subsegmentoId);
  const activeIds = new Set(active.flatMap((s) => s.subsegmentos.map((x) => x.id)));
  const inactiveLinked = await getPrisma().subsegmento.findMany({
    where: { id: { in: linkedIds.filter((x) => !activeIds.has(x)) } },
    select: { id: true, nome: true, segmento: { select: { id: true, nome: true } } },
  });
  const catalog = active.map((seg) => ({
    id: seg.id,
    nome: seg.nome,
    subsegmentos: [
      ...seg.subsegmentos,
      ...inactiveLinked
        .filter((s) => s.segmento.id === seg.id)
        .map((s) => ({ id: s.id, nome: s.nome, inativo: true })),
    ],
  }));
  for (const s of inactiveLinked) {
    if (!catalog.some((c) => c.id === s.segmento.id)) {
      catalog.push({
        id: s.segmento.id,
        nome: `${s.segmento.nome} (segmento inativo)`,
        subsegmentos: [{ id: s.id, nome: s.nome, inativo: true }],
      });
    }
  }

  const { user } = prestador;
  return (
    <>
      <Link
        href="/donos/prestadores"
        className="mb-3 inline-block text-sm underline underline-offset-4"
      >
        ← Voltar para prestadores
      </Link>
      <PageHeader
        title={user.name}
        description={
          isNew ? "Prestador cadastrado. Agora adicione as cidades e gere o convite." : undefined
        }
        action={<StatusBadge active={user.active} />}
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-lg border p-4">
          <h2 className="mb-3 text-lg font-semibold">Convite</h2>
          <InvitePanel
            prestadorId={prestador.id}
            nome={user.name}
            telefone={prestador.telefone}
            status={invite ? conviteStatus(invite) : null}
            hasPassword={user.accounts.length > 0}
            active={user.active}
          />
        </section>

        <section className="rounded-lg border p-4">
          <h2 className="mb-1 text-lg font-semibold">Cidades atendidas</h2>
          <p className="mb-3 text-sm text-muted-foreground">
            O prestador só vê pedidos das cidades listadas aqui. Sem cidade, a fila dele fica vazia.
          </p>
          {prestador.cidades.length === 0 ? (
            <p className="mb-3 text-sm">Nenhuma cidade ainda.</p>
          ) : (
            <ul className="mb-3 grid gap-2">
              {prestador.cidades.map(({ cidade }) => (
                <li
                  key={cidade.id}
                  className="flex items-center justify-between gap-2 rounded-md bg-muted/40 px-3 py-2"
                  data-testid="cidade"
                >
                  <span>
                    {cidade.nome}/{cidade.uf}
                  </span>
                  <ActionForm
                    action={removeCidadeAction}
                    submitLabel="Remover"
                    buttonVariant="ghost"
                    buttonClassName="min-h-9"
                  >
                    <input type="hidden" name="id" value={prestador.id} />
                    <input type="hidden" name="cidadeId" value={cidade.id} />
                  </ActionForm>
                </li>
              ))}
            </ul>
          )}
          <ActionForm action={addCidadeAction} submitLabel="Adicionar cidade" resetOnSuccess>
            <input type="hidden" name="id" value={prestador.id} />
            <div className="grid grid-cols-[1fr_6rem] gap-3">
              <TextField name="cidade" label="Cidade" required maxLength={80} />
              <SelectField
                name="uf"
                label="UF"
                options={UFS.map((uf) => ({ value: uf, label: uf }))}
                defaultValue="SP"
              />
            </div>
          </ActionForm>
        </section>
      </div>

      <section className="mt-6 rounded-lg border p-4">
        <h2 className="mb-3 text-lg font-semibold">Dados do prestador</h2>
        <ActionForm
          action={updatePrestadorAction}
          submitLabel="Salvar dados"
          successMessage="Dados salvos."
          className="max-w-xl"
        >
          <input type="hidden" name="id" value={prestador.id} />
          <PrestadorFields
            catalog={catalog}
            values={{
              nome: user.name,
              email: user.email,
              telefone: prestador.telefone,
              documento: prestador.documento,
              subsegmentoIds: linkedIds,
            }}
          />
        </ActionForm>
      </section>

      <section className="mt-6 rounded-lg border p-4" aria-labelledby="titulo-pedidos-prestador">
        <h2 id="titulo-pedidos-prestador" className="mb-3 text-lg font-semibold">
          Pedidos deste prestador
        </h2>
        <AvaliacaoResumoDonos prestadorId={prestador.id} />
        {pedidos.length === 0 ? (
          <p className="text-sm">Ele ainda não pegou nenhum pedido.</p>
        ) : (
          <ul className="grid gap-2">
            {pedidos.map((p) => (
              <li key={p.id} data-testid="pedido-do-prestador">
                <Link
                  href={`/donos/pedidos/${p.id}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/40 px-3 py-2 hover:bg-accent"
                >
                  <span>
                    #{p.id} · {p.subsegmento.nome} · {p.bairro}, {p.cidade.nome}/{p.cidade.uf}
                  </span>
                  <span className="text-sm font-medium">{STATUS_LABEL[p.status]}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="mt-6 rounded-lg border p-4">
        <h2 className="mb-1 text-lg font-semibold">
          {user.active ? "Desativar prestador" : "Reativar prestador"}
        </h2>
        <p className="mb-3 text-sm text-muted-foreground">
          {user.active
            ? "Desativado, ele não entra mais no app e não recebe pedidos. Nada é apagado; dá para reativar depois."
            : "Reativado, ele volta a entrar e a ver os pedidos das cidades e serviços dele."}
        </p>
        <ActionForm
          action={togglePrestadorAction}
          submitLabel={user.active ? "Desativar" : "Reativar"}
          buttonVariant={user.active ? "destructive" : "default"}
          confirmMessage={
            user.active ? `Desativar ${user.name}? Ele sai do app na hora.` : undefined
          }
        >
          <input type="hidden" name="id" value={prestador.id} />
          <input type="hidden" name="ativo" value={user.active ? "false" : "true"} />
        </ActionForm>
      </section>
    </>
  );
}
