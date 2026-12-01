"use server";

import { requireCliente } from "@/server/clientes/clientes";
import { int, str } from "@/server/form";
import { createPedido } from "@/server/pedidos/pedidos";

export type CreatePedidoState = { error: string | null; pedidoId?: number };

/** Cria o pedido do cliente logado (o id do cliente vem da sessão). */
export async function createPedidoAction(
  _prev: CreatePedidoState,
  formData: FormData,
): Promise<CreatePedidoState> {
  const cliente = await requireCliente();
  const respostas: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    const match = /^resposta_(\d{1,9})$/.exec(key);
    if (match && typeof value === "string") respostas[match[1]!] = value.slice(0, 2000);
    if (Object.keys(respostas).length > 100) break;
  }
  const result = await createPedido(cliente.id, {
    subsegmentoId: int(formData, "subsegmentoId"),
    cidadeId: int(formData, "cidadeId"),
    bairro: str(formData, "bairro", 200),
    descricao: str(formData, "descricao", 3000),
    prazo: str(formData, "prazo", 20) as "urgente",
    respostas,
  });
  if (!result.ok) return { error: result.error };
  return { error: null, pedidoId: result.data.id };
}
