"use server";

import { redirect } from "next/navigation";
import { getAuth } from "@/server/auth/auth";
import { loginWithPassword } from "@/server/auth/login";
import { getSessionUser } from "@/server/auth/session";
import { authorizePathAfterLogin, EXPIRED, isSignedQueryValid } from "@/server/mcp/oauth-flow";
import { currentRequestHeaders } from "@/server/request";

export type McpFormState = { error: string | null };

/** Login do MCP: só donos. Depois volta ao fluxo OAuth com o pedido original. */
export async function mcpLoginAction(
  _prev: McpFormState,
  formData: FormData,
): Promise<McpFormState> {
  const query = String(formData.get("oauth_query") ?? "");
  if (!(await isSignedQueryValid(query))) return { error: EXPIRED };
  const result = await loginWithPassword(
    {
      email: String(formData.get("email") ?? ""),
      password: String(formData.get("password") ?? ""),
    },
    await currentRequestHeaders(),
    new Date(),
    { onlyRoles: ["dono"] },
  );
  if (!result.ok) return { error: result.error };
  // Dono com troca de senha pendente troca primeiro; depois conecta de novo pelo Claude.
  if (result.redirectTo === "/trocar-senha") redirect("/trocar-senha");
  redirect(authorizePathAfterLogin(query));
}

/**
 * Autorizar ou recusar. O papel é conferido de novo aqui (sessão no servidor):
 * quem não é dono só consegue recusar.
 */
export async function mcpConsentAction(
  _prev: McpFormState,
  formData: FormData,
): Promise<McpFormState> {
  const query = String(formData.get("oauth_query") ?? "");
  if (!(await isSignedQueryValid(query))) return { error: EXPIRED };
  const h = await currentRequestHeaders();
  const user = await getSessionUser(h);
  if (!user) return { error: "Sua sessão terminou. Volte ao Claude e conecte de novo." };
  const accept =
    formData.get("decisao") === "autorizar" && user.role === "dono" && !user.mustChangePassword;
  let url: string;
  try {
    const result = (await getAuth().api.oauth2Consent({
      body: { accept, oauth_query: query },
      headers: h,
    })) as { url?: string };
    if (!result?.url) return { error: EXPIRED };
    url = result.url;
  } catch {
    return { error: EXPIRED };
  }
  redirect(url);
}
