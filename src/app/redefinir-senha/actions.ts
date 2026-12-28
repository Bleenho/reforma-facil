"use server";

import { resetPassword } from "@/server/auth/password-reset";

export type ResetState = { error: string | null; done: boolean; role?: string };

export async function resetPasswordAction(
  _prev: ResetState,
  formData: FormData,
): Promise<ResetState> {
  const result = await resetPassword(String(formData.get("token") ?? ""), {
    newPassword: String(formData.get("newPassword") ?? ""),
    confirmPassword: String(formData.get("confirmPassword") ?? ""),
  });
  return result.ok
    ? { error: null, done: true, role: result.role }
    : { error: result.error, done: false };
}
