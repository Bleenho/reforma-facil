"use server";

import { redirect } from "next/navigation";
import { criarSenhaCliente } from "@/server/auth/change-password";
import { getCurrentSessionToken, requireRole } from "@/server/auth/session";
import type { FormState } from "@/server/form";

export async function criarSenhaAction(_prev: FormState, formData: FormData): Promise<FormState> {
  // O id vem da sessão: o cliente só cria a própria senha.
  const user = await requireRole("cliente");
  const result = await criarSenhaCliente(
    user.id,
    {
      newPassword: String(formData.get("newPassword") ?? ""),
      confirmPassword: String(formData.get("confirmPassword") ?? ""),
    },
    await getCurrentSessionToken(),
  );
  if (!result.ok) return { error: result.error };
  redirect("/cliente/conta?senha=criada");
}
