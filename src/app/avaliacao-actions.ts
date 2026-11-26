"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/server/auth/session";
import {
  avaliarServico,
  moderarAvaliacao,
  responderAvaliacao,
} from "@/server/avaliacoes/avaliacoes";
import { requireCliente } from "@/server/clientes/clientes";
import { type FormState, int, str, successState } from "@/server/form";

// Papel e id do usuário vêm sempre da sessão.

export async function avaliarAction(_p: FormState, fd: FormData): Promise<FormState> {
  const cliente = await requireCliente();
  const pedidoId = int(fd, "pedidoId");
  const result = await avaliarServico(cliente, pedidoId, {
    nota: Number(str(fd, "nota", 2)),
    comentario: str(fd, "comentario", 1500),
  });
  if (!result.ok) return { error: result.error };
  revalidatePath(`/cliente/pedidos/${pedidoId}`);
  return successState();
}

export async function responderAvaliacaoAction(_p: FormState, fd: FormData): Promise<FormState> {
  const user = await requireRole("prestador");
  const result = await responderAvaliacao(user, int(fd, "avaliacaoId"), str(fd, "texto", 1500));
  if (!result.ok) return { error: result.error };
  revalidatePath("/prestador/avaliacoes");
  revalidatePath(`/prestador/pedidos/${int(fd, "pedidoId")}`);
  return successState();
}

export async function moderarAction(_p: FormState, fd: FormData): Promise<FormState> {
  const user = await requireRole("dono");
  const acao = str(fd, "acao", 10) === "reexibir" ? "reexibir" : "ocultar";
  const result = await moderarAvaliacao(user, int(fd, "avaliacaoId"), acao, str(fd, "motivo", 400));
  if (!result.ok) return { error: result.error };
  revalidatePath("/donos/comentarios");
  return successState();
}
