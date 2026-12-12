"use server";

import { after } from "next/server";
import { confirmEmail, requestEmailConfirmationResend } from "@/server/auth/email-confirmation";
import { requireRole } from "@/server/auth/session";
import { clientIpFrom, currentRequestHeaders } from "@/server/request";

export type ConfirmState = { error: string | null; done: boolean };

/** Confirmar é um POST (botão): abrir o link, sozinho, não confirma nada. */
export async function confirmarEmailAction(
  _prev: ConfirmState,
  formData: FormData,
): Promise<ConfirmState> {
  const token = String(formData.get("token") ?? "").slice(0, 200);
  const result = await confirmEmail(token);
  return result.ok ? { error: null, done: true } : { error: result.error, done: false };
}

export type ResendState = { message: string | null; error: string | null };

/** Reenvio do link pelo cliente logado. O id vem da sessão; limite por usuário e por IP. */
export async function reenviarConfirmacaoAction(): Promise<ResendState> {
  const user = await requireRole("cliente");
  const result = await requestEmailConfirmationResend(
    user.id,
    clientIpFrom(await currentRequestHeaders()),
    { defer: (task) => after(task) },
  );
  return result.ok
    ? { message: result.message, error: null }
    : { message: null, error: result.error };
}
