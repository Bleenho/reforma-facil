"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { markRead } from "@/server/avisos/avisos";
import { requireRole } from "@/server/auth/session";
import { requireCliente } from "@/server/clientes/clientes";
import { type FormState, int, str, successState } from "@/server/form";
import {
  cancelarPedido,
  cancelarPedidoPelaEquipe,
  enviarMensagem,
  pegarPedido,
  soltarPedido,
} from "@/server/pedidos/fluxo";

// Ações do andamento do pedido. Papel e id do usuário vêm sempre da sessão.

function refresh(pedidoId: number) {
  revalidatePath(`/prestador/pedidos/${pedidoId}`);
  revalidatePath(`/cliente/pedidos/${pedidoId}`);
  revalidatePath(`/donos/pedidos/${pedidoId}`);
  revalidatePath("/prestador/fila");
  revalidatePath("/prestador/meus-pedidos");
}

export async function pegarPedidoAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("prestador");
  const id = int(formData, "pedidoId");
  const result = await pegarPedido(user, id);
  refresh(id);
  return result.ok ? successState() : { error: result.error };
}

export async function soltarPedidoAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("prestador");
  const id = int(formData, "pedidoId");
  const result = await soltarPedido(user, id);
  refresh(id);
  return result.ok ? successState() : { error: result.error };
}

export async function cancelarPedidoAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const cliente = await requireCliente();
  const id = int(formData, "pedidoId");
  const result = await cancelarPedido(cliente, id, str(formData, "motivo", 300));
  refresh(id);
  return result.ok ? successState() : { error: result.error };
}

export async function enviarMensagemAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireRole(["cliente", "prestador", "dono"]);
  const id = int(formData, "pedidoId");
  const result = await enviarMensagem(user, id, str(formData, "texto", 2000));
  if (!result.ok) return { error: result.error };
  refresh(id);
  return successState();
}

export async function marcarAvisosLidosAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireRole(["cliente", "prestador", "dono"]);
  const id = int(formData, "avisoId");
  await markRead(user.id, id || undefined);
  revalidatePath("/prestador/avisos");
  revalidatePath("/cliente/avisos");
  revalidatePath("/donos/avisos");
  return successState();
}

export async function cancelarPelaEquipeAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const user = await requireRole("dono");
  const id = int(formData, "pedidoId");
  const result = await cancelarPedidoPelaEquipe(user, id, str(formData, "motivo", 300));
  refresh(id);
  return result.ok ? successState() : { error: result.error };
}

/** Pegar direto da fila: deu certo, abre o pedido; perdeu a corrida, mostra o aviso no cartão. */
export async function pegarDaFilaAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const user = await requireRole("prestador");
  const id = int(formData, "pedidoId");
  const result = await pegarPedido(user, id);
  if (!result.ok) return { error: result.error };
  refresh(id);
  redirect(`/prestador/pedidos/${id}`);
}
