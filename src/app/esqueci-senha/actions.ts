"use server";

import { after } from "next/server";
import { requestPasswordReset } from "@/server/auth/password-reset";
import { clientIpFrom, currentRequestHeaders } from "@/server/request";

export type ForgotState = { message: string | null };

export async function forgotPasswordAction(
  _prev: ForgotState,
  formData: FormData,
): Promise<ForgotState> {
  const ip = clientIpFrom(await currentRequestHeaders());
  const result = await requestPasswordReset(String(formData.get("email") ?? ""), ip, {
    defer: (task) => after(task),
  });
  return { message: result.message };
}
