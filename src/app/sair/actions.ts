"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getPrisma } from "@/lib/db/prisma";
import { getAuth } from "@/server/auth/auth";
import { getSessionUser } from "@/server/auth/session";
import { LOGIN_BY_ROLE } from "@/server/auth/roles";

/**
 * Encerra a sessão (apaga no banco e o cookie) e volta ao login do perfil.
 * Com `pushEndpoint`, este aparelho também para de receber as notificações
 * de quem saiu (só apaga a inscrição dessa pessoa).
 */
export async function logoutAction(formData?: FormData) {
  const user = await getSessionUser();
  const endpoint = formData?.get("pushEndpoint");
  if (user && typeof endpoint === "string" && endpoint.length <= 1000) {
    await getPrisma()
      .pushInscricao.deleteMany({ where: { userId: user.id, endpoint } })
      .catch(() => undefined);
  }
  try {
    await getAuth().api.signOut({ headers: await headers() });
  } catch {
    // Sessão já encerrada: segue para o login.
  }
  redirect(user ? LOGIN_BY_ROLE[user.role] : "/");
}
