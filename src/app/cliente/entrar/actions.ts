"use server";

import { after } from "next/server";
import { getAuth } from "@/server/auth/auth";
import { requestClientMagicLink } from "@/server/auth/client-login";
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
