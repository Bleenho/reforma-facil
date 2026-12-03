"use server";

import { revalidatePath } from "next/cache";
import { requireRole } from "@/server/auth/session";
import { type FormState, successState } from "@/server/form";
import { revokeMcpAccess } from "@/server/mcp/access";

/** Desconecta o Claude (MCP) do dono da sessão: o acesso para na hora. */
export async function desconectarClaudeAction(): Promise<FormState> {
  const user = await requireRole("dono");
  await revokeMcpAccess(user.id);
  revalidatePath("/donos/conta");
  return successState();
}
