import { ArrowLeft, MessageCircle, Phone, Star } from "lucide-react";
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
import { Button } from "@/components/ui/button";
import { formatPhone, whatsappUrl } from "@/lib/br";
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
      <Link
        href="/cliente"
        className="inline-flex w-fit items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" aria-hidden />
        Meus pedidos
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
        <section className="panel card-tone" aria-labelledby="titulo-prestador">
          <h2 id="titulo-prestador" className="mb-3 text-lg font-bold">
            Seu prestador
          </h2>
          <div className="flex items-center gap-3">
            <span
              className="flex size-12 shrink-0 items-center justify-center rounded-full bg-primary/15 font-display text-lg font-extrabold text-brand"
              aria-hidden
            >
              {pedido.prestador.user.name.trim().charAt(0).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="truncate font-semibold">{pedido.prestador.user.name}</p>
              <p className="text-sm text-muted-foreground">
                {formatPhone(pedido.prestador.telefone)}
              </p>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button asChild size="sm" className="h-10">
              <a
                href={whatsappUrl(
                  pedido.prestador.telefone,
                  `Olá! Sobre o meu pedido ${pedido.id} no Reforma Rápida Brasil.`,
                )}
                target="_blank"
                rel="noopener noreferrer"
              >
                <MessageCircle aria-hidden />
                WhatsApp
              </a>
            </Button>
            <Button asChild size="sm" variant="outline" className="h-10">
              <a href={`tel:+${pedido.prestador.telefone}`}>
                <Phone aria-hidden />
                Ligar
              </a>
            </Button>
            <Button asChild size="sm" variant="ghost" className="h-10">
              <Link href={`/perfil/prestador/${pedido.prestador.id}`}>
                <Star aria-hidden />
                Ver avaliações do prestador
              </Link>
            </Button>
          </div>
        </section>
      ) : null}

      <AvaliacaoPedido user={cliente} pedidoId={pedido.id} clienteId={cliente.id} />
      <Negociacao user={cliente} pedidoId={pedido.id} />
      <Chat user={cliente} pedidoId={pedido.id} />
      <StatusTimeline items={historico} />

      {CANCELAVEL_PELO_CLIENTE.includes(pedido.status) ? (
        <details className="panel">
          <summary className="cursor-pointer font-medium text-muted-foreground">
            Cancelar pedido
          </summary>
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
