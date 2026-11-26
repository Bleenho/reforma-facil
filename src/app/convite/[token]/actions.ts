"use server";

import { str } from "@/server/form";
import { clientIpFrom, currentRequestHeaders } from "@/server/request";
import { acceptInvite } from "@/server/prestadores/convites";

export type AcceptState = { error: string | null; done: boolean };

export async function acceptInviteAction(
  _prev: AcceptState,
  formData: FormData,
): Promise<AcceptState> {
  const result = await acceptInvite(
    str(formData, "token", 300),
    {
      password: str(formData, "password", 300),
      confirmPassword: str(formData, "confirmPassword", 300),
    },
    new Date(),
    clientIpFrom(await currentRequestHeaders()),
  );
  return result.ok ? { error: null, done: true } : { error: result.error, done: false };
}
