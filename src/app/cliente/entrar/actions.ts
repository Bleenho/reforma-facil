"use server";

import { redirect } from "next/navigation";
import { after } from "next/server";
import { getAuth } from "@/server/auth/auth";
import { requestClientMagicLink } from "@/server/auth/client-login";
import { loginWithPassword } from "@/server/auth/login";
import { str } from "@/server/form";
import { clientIpFrom, currentRequestHeaders } from "@/server/request";

export type MagicLinkState = { message: string | null; error: string | null };

export async function magicLinkAction(
  _prev: MagicLinkState,
  formData: FormData,
): Promise<MagicLinkState> {
  const requestHeaders = await currentRequestHeaders();
  return requestClientMagicLink(
    str(formData, "email", 300),
    clientIpFrom(requestHeaders),
    str(formData, "next", 300),
    {
      defer: (task) => after(task),
      sendLink: (email, callbackURL) =>
        getAuth().api.signInMagicLink({
          body: {
            email,
            callbackURL,
            newUserCallbackURL: callbackURL,
            errorCallbackURL: "/cliente/entrar?erro=link",
          },
          headers: requestHeaders,
        }),
    },
  );
}

export type ClientePasswordState = { error: string | null };

/** Entrada do cliente com e-mail e senha. Só clientes; dono e prestador recebem a mensagem genérica. */
export async function clientePasswordAction(
  _prev: ClientePasswordState,
  formData: FormData,
): Promise<ClientePasswordState> {
  const result = await loginWithPassword(
    { email: str(formData, "email", 300), password: String(formData.get("password") ?? "") },
    await currentRequestHeaders(),
    new Date(),
    { onlyRoles: ["cliente"], next: str(formData, "next", 300) },
  );
  if (!result.ok) return { error: result.error };
  redirect(result.redirectTo);
}
