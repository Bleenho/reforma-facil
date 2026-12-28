"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { getSessionUser } from "@/server/auth/session";
import { cadastrarClienteComPedido } from "@/server/clientes/cadastro-com-pedido";
import { requireCliente } from "@/server/clientes/clientes";
import { int, str } from "@/server/form";
import { createPedido } from "@/server/pedidos/pedidos";
import { findRascunho, RASCUNHO_COOKIE } from "@/server/pedidos/rascunhos";
import { clientIpFrom, currentRequestHeaders } from "@/server/request";

export type CreatePedidoState = { error: string | null };

function pedidoFrom(formData: FormData) {
  const respostas: Record<string, string> = {};
  for (const [key, value] of formData.entries()) {
    const match = /^resposta_(\d{1,9})$/.exec(key);
    if (match && typeof value === "string") respostas[match[1]!] = value.slice(0, 2000);
    if (Object.keys(respostas).length > 100) break;
  }
  return {
    subsegmentoId: int(formData, "subsegmentoId"),
    cidadeId: int(formData, "cidadeId"),
    bairro: str(formData, "bairro", 200),
    descricao: str(formData, "descricao", 3000),
    prazo: str(formData, "prazo", 20) as "urgente",
    respostas,
  };
}

/**
 * Cria o pedido e vai para a tela dele. Cliente logado: cria direto (o id vem
 * da sessão). Sem sessão: cria a conta (nome, WhatsApp, e-mail e senha) e o
 * pedido de uma vez, abre a sessão e segue. Dono e prestador não pedem orçamento.
 */
export async function createPedidoAction(
  _prev: CreatePedidoState,
  formData: FormData,
): Promise<CreatePedidoState> {
  const jar = await cookies();
  const token = jar.get(RASCUNHO_COOKIE)?.value ?? null;
  const user = await getSessionUser();
  let pedidoId: number;

  if (user) {
    if (user.role !== "cliente") redirect("/acesso-negado");
    const cliente = await requireCliente();
    const rascunho = await findRascunho(token);
    const result = await createPedido(cliente.id, pedidoFrom(formData), {
      rascunhoId: rascunho?.id,
    });
    if (!result.ok) return { error: result.error };
    pedidoId = result.data.id;
  } else {
    const requestHeaders = await currentRequestHeaders();
    const result = await cadastrarClienteComPedido(
      {
        nome: str(formData, "nome", 200),
        telefone: str(formData, "telefone", 40),
        email: str(formData, "email", 300),
        senha: String(formData.get("senha") ?? "").slice(0, 200),
      },
      pedidoFrom(formData),
      {
        ip: clientIpFrom(requestHeaders),
        requestHeaders,
        rascunhoToken: token,
        defer: (task) => after(task),
      },
    );
    if (!result.ok) return { error: result.error };
    pedidoId = result.data.pedidoId;
    if (!result.data.sessaoAberta) {
      jar.delete(RASCUNHO_COOKIE);
      redirect(
        `/cliente/entrar?next=${encodeURIComponent(`/cliente/pedidos/${pedidoId}?enviado=1`)}`,
      );
    }
  }
  jar.delete(RASCUNHO_COOKIE);
  redirect(`/cliente/pedidos/${pedidoId}?enviado=1`);
}
