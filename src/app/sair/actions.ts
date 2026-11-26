"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getAuth } from "@/server/auth/auth";
import { getSessionUser } from "@/server/auth/session";
import { LOGIN_BY_ROLE } from "@/server/auth/roles";

/** Encerra a sessão (apaga no banco e o cookie) e volta ao login do perfil. */
export async function logoutAction() {
  const user = await getSessionUser();
  try {
    await getAuth().api.signOut({ headers: await headers() });
  } catch {
    // Sessão já encerrada: segue para o login.
  }
  redirect(user ? LOGIN_BY_ROLE[user.role] : "/");
}
