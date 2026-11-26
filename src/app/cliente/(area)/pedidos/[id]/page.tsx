import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cancelarPedidoAction } from "@/app/pedido-actions";
import { ActionForm } from "@/components/action-form";
import { AvaliacaoPedido } from "@/components/avaliacao/avaliacao-pedido";
import { Chat } from "@/components/chat/chat";
import { Negociacao } from "@/components/negociacao/negociacao";
import { TextField } from "@/components/fields";
import { FormMessage } from "@/components/form-message";
import { PedidoResumo } from "@/components/pedido-resumo";
import { StatusTimeline } from "@/components/status-timeline";
import { formatPhone } from "@/lib/br";
import { requireCliente } from "@/server/clientes/clientes";
import { detalheParaCliente } from "@/server/pedidos/consultas";
import { listHistorico } from "@/server/pedidos/fluxo";
import { CANCELAVEL_PELO_CLIENTE } from "@/server/pedidos/status";

export const metadata: Metadata = { title: "Meu pedido | Reforma Rápida Brasil" };

export default async function ClientePedidoPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ enviado?: string; fotos_falharam?: string }>;
}) {
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) notFound();
  const cliente = await requireCliente(`/cliente/pedidos/${id}`);
  // Só os pedidos do próprio cliente (o id vem da sessão).
  const pedido = await detalheParaCliente(cliente.id, id);
  if (!pedido) notFound();
  const historico = (await listHistorico(cliente, id)) ?? [];
  const sp = await searchParams;

  return (
    <div className="grid gap-6">
      <Link href="/cliente" className="text-sm underline underline-offset-4">
        ← Meus pedidos
      </Link>
      {sp.enviado === "1" ? (
        <FormMessage success="Pedido enviado! Os prestadores do serviço e da sua cidade já podem ver. Você recebe um aviso quando alguém pegar." />
      ) : null}
      {sp.fotos_falharam ? (
        <FormMessage error="Algumas fotos não foram enviadas. O pedido foi salvo mesmo assim." />
      ) : null}
      <h1 className="sr-only">Pedido {pedido.id}</h1>
      <PedidoResumo pedido={pedido} />

      {pedido.prestador ? (
        <section className="rounded-lg border p-4" aria-labelledby="titulo-prestador">
          <h2 id="titulo-prestador" className="mb-2 text-lg font-semibold">
            Seu prestador
          </h2>
          <p className="font-medium">{pedido.prestador.user.name}</p>
          <p>{formatPhone(pedido.prestador.telefone)}</p>
          <Link
            href={`/perfil/prestador/${pedido.prestador.id}`}
            className="mt-2 inline-block text-sm underline underline-offset-4"
          >
            Ver avaliações do prestador
          </Link>
        </section>
      ) : null}

      <AvaliacaoPedido user={cliente} pedidoId={pedido.id} clienteId={cliente.id} />
      <Negociacao user={cliente} pedidoId={pedido.id} />
      <Chat user={cliente} pedidoId={pedido.id} />
      <StatusTimeline items={historico} />

      {CANCELAVEL_PELO_CLIENTE.includes(pedido.status) ? (
        <details className="rounded-lg border p-4">
          <summary className="cursor-pointer font-medium">Cancelar pedido</summary>
          <ActionForm
            action={cancelarPedidoAction}
            submitLabel="Cancelar este pedido"
            buttonVariant="destructive"
            confirmMessage="Cancelar o pedido? Ele sai da fila e o prestador (se houver) é avisado."
            className="mt-3"
          >
            <input type="hidden" name="pedidoId" value={pedido.id} />
            <TextField name="motivo" label="Motivo (opcional)" maxLength={200} />
          </ActionForm>
        </details>
      ) : null}
    </div>
  );
}
