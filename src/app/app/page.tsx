import { redirect } from "next/navigation";
import { getSessionUser, homeFor } from "@/server/auth/session";

export const dynamic = "force-dynamic";

/** Onde o aplicativo instalado abre: a área de quem está logado, ou a página inicial. */
export default async function AbrirApp() {
  const user = await getSessionUser();
  redirect(user ? homeFor(user) : "/");
}
