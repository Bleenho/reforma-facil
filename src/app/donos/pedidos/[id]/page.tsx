import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cancelarPelaEquipeAction } from "@/app/pedido-actions";
import { ActionForm } from "@/components/action-form";
import { Chat } from "@/components/chat/chat";
import { TextField } from "@/components/fields";
import { PedidoResumo } from "@/components/pedido-resumo";
import { StatusTimeline } from "@/components/status-timeline";
import { formatPhone } from "@/lib/br";
import { requireRole } from "@/server/auth/session";
import { detalheParaDonos } from "@/server/donos/pedidos";
import { listHistorico } from "@/server/pedidos/fluxo";
import { PedidoExtrasDonos } from "./extras";

export const metadata: Metadata = { title: "Pedido | Donos | Reforma Rápida Brasil" };

export default async function DonoPedidoPage({ params }: { params: Promise<{ id: string }> }) {
  const user = await requireRole("dono");
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) notFound();
  const pedido = await detalheParaDonos(id);
  if (!pedido) notFound();
  const historico = (await listHistorico(user, id)) ?? [];

  return (
    <div className="grid gap-6">
      <Link href="/donos/pedidos" className="text-sm underline underline-offset-4">
        ← Pedidos
      </Link>
      <h1 className="text-2xl font-bold">Pedido #{pedido.id}</h1>
      <PedidoResumo pedido={pedido} />

      <div className="grid gap-4 sm:grid-cols-2">
        <section className="rounded-lg border p-4">
          <h2 className="mb-2 text-lg font-semibold">Cliente</h2>
          <p className="font-medium">{pedido.cliente.clientePerfil?.nome ?? pedido.cliente.name}</p>
          {pedido.cliente.clientePerfil ? (
            <p>{formatPhone(pedido.cliente.clientePerfil.telefone)}</p>
          ) : null}
          <p className="break-all text-sm text-muted-foreground">{pedido.cliente.email}</p>
        </section>
        <section className="rounded-lg border p-4">
          <h2 className="mb-2 text-lg font-semibold">Prestador</h2>
          {pedido.prestador ? (
            <>
              <Link
                href={`/donos/prestadores/${pedido.prestador.id}`}
                className="font-medium underline underline-offset-4"
              >
                {pedido.prestador.user.name}
              </Link>
              <p>{formatPhone(pedido.prestador.telefone)}</p>
              {pedido.pegoEm ? (
                <p className="text-sm text-muted-foreground">
                  Pegou em {pedido.pegoEm.toLocaleString("pt-BR")}
                </p>
              ) : null}
            </>
          ) : (
            <p>Ninguém pegou ainda.</p>
          )}
        </section>
      </div>

      <PedidoExtrasDonos pedidoId={pedido.id} />
      <Chat user={user} pedidoId={pedido.id} />
      <StatusTimeline items={historico} />

      {!["concluido", "cancelado"].includes(pedido.status) ? (
        <details className="rounded-lg border p-4">
          <summary className="cursor-pointer font-medium">Cancelar pedido (equipe)</summary>
          <ActionForm
            action={cancelarPelaEquipeAction}
            submitLabel="Cancelar pedido"
            buttonVariant="destructive"
            confirmMessage="Cancelar este pedido? Cliente e prestador serão avisados."
            className="mt-3"
          >
            <input type="hidden" name="pedidoId" value={pedido.id} />
            <TextField name="motivo" label="Motivo (obrigatório)" required maxLength={250} />
          </ActionForm>
        </details>
      ) : null}
    </div>
  );
}
