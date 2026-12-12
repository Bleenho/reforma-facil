"use server";

import { redirect } from "next/navigation";
import { changePassword } from "@/server/auth/change-password";
import { HOME_BY_ROLE } from "@/server/auth/roles";
import { getCurrentSessionToken, requireRole } from "@/server/auth/session";

export type ChangePasswordState = { error: string | null };

export async function changePasswordAction(
  _prev: ChangePasswordState,
  formData: FormData,
): Promise<ChangePasswordState> {
  const user = await requireRole(["dono", "prestador", "cliente"], {
    allowPendingPasswordChange: true,
  });
  const result = await changePassword(
    user.id,
    {
      currentPassword: String(formData.get("currentPassword") ?? ""),
      newPassword: String(formData.get("newPassword") ?? ""),
      confirmPassword: String(formData.get("confirmPassword") ?? ""),
    },
    await getCurrentSessionToken(),
  );
  if (!result.ok) return { error: result.error };
  redirect(HOME_BY_ROLE[user.role]);
}
