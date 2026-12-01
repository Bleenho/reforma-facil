import { redirect } from "next/navigation";
import { z } from "zod";
import { getPrisma } from "@/lib/db/prisma";
import { normalizePhone } from "@/lib/br";
import { requireRole, type SessionUser } from "@/server/auth/session";
import { fail, isUniqueViolation, ok, type Result, zodError } from "@/server/result";

export const perfilInput = z.object({
  nome: z.string().trim().min(2, "Informe seu nome.").max(120, "Nome muito longo."),
  telefone: z.string().transform((v, ctx) => {
    const phone = normalizePhone(v);
    if (!phone) {
      ctx.addIssue({
        code: "custom",
        message: "Informe um telefone com DDD, ex.: (11) 98765-4321.",
      });
      return z.NEVER;
    }
    return phone;
  }),
});

export async function getClientePerfil(userId: string) {
  return getPrisma().clientePerfil.findUnique({
    where: { userId },
    select: { id: true, nome: true, telefone: true },
  });
}

/**
 * Cria (ou atualiza) o perfil do próprio cliente logado. Idempotente: reenviar
 * não duplica. O id vem sempre da sessão.
 */
export async function saveClientePerfil(
  userId: string,
  input: { nome: string; telefone: string },
): Promise<Result> {
  const parsed = perfilInput.safeParse(input);
  if (!parsed.success) return zodError(parsed.error);
  const user = await getPrisma().user.findUnique({ where: { id: userId }, select: { role: true } });
  if (!user || user.role !== "cliente") return fail("Só clientes têm este cadastro.");
  try {
    await getPrisma().$transaction([
      getPrisma().clientePerfil.upsert({
        where: { userId },
        create: { userId, nome: parsed.data.nome, telefone: parsed.data.telefone },
        update: { nome: parsed.data.nome, telefone: parsed.data.telefone },
      }),
      getPrisma().user.update({ where: { id: userId }, data: { name: parsed.data.nome } }),
    ]);
    return ok(undefined);
  } catch (error) {
    if (isUniqueViolation(error)) return ok(undefined);
    throw error;
  }
}

export type ClienteSession = SessionUser & {
  perfil: { id: number; nome: string; telefone: string };
};

/**
 * Para páginas e actions do cliente: exige sessão de cliente e o cadastro
 * inicial (nome e telefone). Sem cadastro, vai para o formulário e volta depois.
 */
export async function requireCliente(returnTo = "/cliente"): Promise<ClienteSession> {
  const user = await requireRole("cliente");
  const perfil = await getClientePerfil(user.id);
  if (!perfil) redirect(`/cliente/cadastro?next=${encodeURIComponent(returnTo)}`);
  return { ...user, perfil };
}
