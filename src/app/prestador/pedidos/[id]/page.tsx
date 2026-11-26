import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { pegarPedidoAction, soltarPedidoAction } from "@/app/pedido-actions";
import { ActionForm } from "@/components/action-form";
import { AvaliacaoPedido } from "@/components/avaliacao/avaliacao-pedido";
import { Chat } from "@/components/chat/chat";
import { Negociacao } from "@/components/negociacao/negociacao";
import { PedidoResumo } from "@/components/pedido-resumo";
import { StatusTimeline } from "@/components/status-timeline";
import { Button } from "@/components/ui/button";
import { formatPhone, whatsappUrl } from "@/lib/br";
import { requireRole } from "@/server/auth/session";
import { detalheParaPrestador } from "@/server/pedidos/consultas";
import { listHistorico } from "@/server/pedidos/fluxo";
import { EM_ANDAMENTO } from "@/server/pedidos/status";

export const metadata: Metadata = { title: "Pedido | Reforma Rápida Brasil" };

export default async function PrestadorPedidoPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole("prestador");
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) notFound();
  const detalhe = await detalheParaPrestador(user, id);
  if (!detalhe) notFound();
  const { pedido, isMine, contato } = detalhe;
  const historico = (await listHistorico(user, id)) ?? [];
  const canSoltar = isMine && EM_ANDAMENTO.includes(pedido.status);

  return (
    <div className="grid gap-6">
      <Link
        href={isMine ? "/prestador/meus-pedidos" : "/prestador/fila"}
        className="text-sm underline underline-offset-4"
      >
        ← Voltar
      </Link>
      <h1 className="sr-only">Pedido {pedido.id}</h1>
      <PedidoResumo pedido={pedido} />

      {pedido.status === "aberto" && !isMine ? (
        <section className="rounded-lg border p-4">
          <p className="mb-3 text-sm text-muted-foreground">
            Ao pegar o pedido, ele sai da fila dos outros prestadores e você passa a ver o contato
            do cliente.
          </p>
          <ActionForm
            action={pegarPedidoAction}
            submitLabel="Pegar pedido"
            pendingLabel="Pegando..."
            buttonClassName="h-12 w-full text-base"
          >
            <input type="hidden" name="pedidoId" value={pedido.id} />
          </ActionForm>
        </section>
      ) : null}

      {isMine && contato ? (
        <section className="rounded-lg border p-4" aria-labelledby="titulo-contato">
          <h2 id="titulo-contato" className="mb-2 text-lg font-semibold">
            Contato do cliente
          </h2>
          <p className="font-medium">{contato.nome}</p>
          <p>{formatPhone(contato.telefone)}</p>
          <p className="break-all text-sm text-muted-foreground">{contato.email}</p>
          <Button asChild className="mt-3 min-h-11">
            <a
              href={whatsappUrl(
                contato.telefone,
                `Olá, ${contato.nome}! Sou ${user.name}, do Reforma Rápida Brasil, sobre o seu pedido.`,
              )}
              target="_blank"
              rel="noopener noreferrer"
            >
              Chamar no WhatsApp
            </a>
          </Button>
        </section>
      ) : null}

      {isMine ? <AvaliacaoPedido user={user} pedidoId={pedido.id} /> : null}
      <Negociacao user={user} pedidoId={pedido.id} />
      <Chat user={user} pedidoId={pedido.id} />
      <StatusTimeline items={historico} />

      {canSoltar ? (
        <section className="rounded-lg border p-4">
          <h2 className="mb-1 text-lg font-semibold">Não vai poder atender?</h2>
          <p className="mb-3 text-sm text-muted-foreground">
            O pedido volta para a fila e o cliente é avisado.
          </p>
          <ActionForm
            action={soltarPedidoAction}
            submitLabel="Soltar pedido"
            buttonVariant="outline"
            confirmMessage="Soltar este pedido? Ele volta para a fila dos outros prestadores."
          >
            <input type="hidden" name="pedidoId" value={pedido.id} />
          </ActionForm>
        </section>
      ) : null}
    </div>
  );
}
