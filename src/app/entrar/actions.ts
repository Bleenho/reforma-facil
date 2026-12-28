"use server";

import { redirect } from "next/navigation";
import { loginWithPassword } from "@/server/auth/login";
import { currentRequestHeaders } from "@/server/request";

export type LoginState = { error: string | null };

export async function loginAction(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const result = await loginWithPassword(
    {
      email: String(formData.get("email") ?? ""),
      password: String(formData.get("password") ?? ""),
    },
    await currentRequestHeaders(),
    new Date(),
    { onlyRoles: ["dono", "prestador"] },
  );
  if (!result.ok) return { error: result.error };
  redirect(result.redirectTo);
}
