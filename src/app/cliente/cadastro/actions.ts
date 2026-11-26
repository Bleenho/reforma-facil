"use server";

import { redirect } from "next/navigation";
import { safeClientNext } from "@/server/auth/client-login";
import { requireRole } from "@/server/auth/session";
import { saveClientePerfil } from "@/server/clientes/clientes";
import type { FormState } from "@/server/form";
import { str } from "@/server/form";

export async function saveProfileAction(_prev: FormState, formData: FormData): Promise<FormState> {
  // O id vem da sessão: o cliente só cria o próprio cadastro.
  const user = await requireRole("cliente");
  const result = await saveClientePerfil(user.id, {
    nome: str(formData, "nome", 300),
    telefone: str(formData, "telefone", 40),
  });
  if (!result.ok) return { error: result.error };
  redirect(safeClientNext(str(formData, "next", 300)));
}
