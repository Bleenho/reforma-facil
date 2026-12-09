"use server";

import { requireRole } from "@/server/auth/session";
import { cancelar, inscrever, testar } from "@/server/push/inscricoes";

// Papel e id do usuário vêm sempre da sessão; o navegador só manda os dados do aparelho.
const TODOS = ["prestador", "cliente", "dono"] as const;

export async function inscreverPushAction(input: unknown) {
  const user = await requireRole(TODOS);
  return inscrever(user.id, input);
}

export async function cancelarPushAction(input: unknown) {
  const user = await requireRole(TODOS);
  return cancelar(user.id, input);
}

export async function testarPushAction() {
  const user = await requireRole(TODOS);
  return testar(user.id);
}
