"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/server/auth/session";
import { type FormState, int, str, successState } from "@/server/form";
import { createInvite } from "@/server/prestadores/convites";
import {
  addCidade,
  createPrestador,
  removeCidade,
  setPrestadorAtivo,
  updatePrestador,
} from "@/server/prestadores/prestadores";
import type { Result } from "@/server/result";

// Toda action começa checando o papel "dono" no servidor.

const fields = (formData: FormData) => ({
  nome: str(formData, "nome", 300),
  email: str(formData, "email", 300),
  telefone: str(formData, "telefone", 40),
  documento: str(formData, "documento", 40),
  subsegmentoIds: formData
    .getAll("subsegmentoIds")
    .slice(0, 200)
    .map((v) => Number(v))
    .filter((n) => Number.isSafeInteger(n) && n > 0),
});

function done(result: Result<unknown>, id?: number): FormState {
  if (!result.ok) return { error: result.error };
  revalidatePath("/donos/prestadores");
  if (id) revalidatePath(`/donos/prestadores/${id}`);
  return successState();
}

export async function createPrestadorAction(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  await requireRole("dono");
  const result = await createPrestador(fields(formData));
  if (!result.ok) return { error: result.error };
  revalidatePath("/donos/prestadores");
  redirect(`/donos/prestadores/${result.data.id}?novo=1`);
}

export async function updatePrestadorAction(_prev: FormState, formData: FormData) {
  await requireRole("dono");
  const id = int(formData, "id");
  return done(await updatePrestador(id, fields(formData)), id);
}

export async function togglePrestadorAction(_prev: FormState, formData: FormData) {
  await requireRole("dono");
  const id = int(formData, "id");
  return done(await setPrestadorAtivo(id, str(formData, "ativo", 5) === "true"), id);
}

export async function addCidadeAction(_prev: FormState, formData: FormData) {
  await requireRole("dono");
  const id = int(formData, "id");
  return done(
    await addCidade(id, { nome: str(formData, "cidade", 200), uf: str(formData, "uf", 2) }),
    id,
  );
}

export async function removeCidadeAction(_prev: FormState, formData: FormData) {
  await requireRole("dono");
  const id = int(formData, "id");
  return done(await removeCidade(id, int(formData, "cidadeId")), id);
}

export type InviteState = { error: string | null; link?: string; expiresAt?: string };

export async function createInviteAction(
  _prev: InviteState,
  formData: FormData,
): Promise<InviteState> {
  const user = await requireRole("dono");
  const id = int(formData, "id");
  const result = await createInvite(id, user.id);
  if (!result.ok) return { error: result.error };
  revalidatePath(`/donos/prestadores/${id}`);
  return { error: null, link: result.data.link, expiresAt: result.data.expiresAt.toISOString() };
}
