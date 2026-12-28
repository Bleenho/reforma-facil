"use server";

import { revalidatePath } from "next/cache";
import {
  createPergunta,
  createSegmento,
  createSubsegmento,
  move,
  setPerguntaAtiva,
  setSegmentoAtivo,
  setSegmentoExigeAprovacaoEtapa,
  setSubsegmentoAtivo,
  updatePergunta,
  updateSegmento,
  updateSubsegmento,
} from "@/server/catalog/catalog";
import { requireRole } from "@/server/auth/session";
import { bool, type FormState, int, lines, str, successState } from "@/server/form";
import type { Result } from "@/server/result";

// Toda action começa checando o papel "dono" no servidor (sessão, nunca o formulário).

function done(result: Result<unknown>, paths: string[] = []): FormState {
  if (!result.ok) return { error: result.error };
  revalidatePath("/donos/segmentos");
  for (const path of paths) revalidatePath(path);
  return successState();
}

const segmentoFields = (formData: FormData) => ({
  nome: str(formData, "nome", 200),
  descricao: str(formData, "descricao", 1000),
});

const perguntaFields = (formData: FormData) => ({
  texto: str(formData, "texto", 500),
  tipo: str(formData, "tipo", 30) as "texto_curto",
  obrigatoria: bool(formData, "obrigatoria"),
  opcoes: lines(formData, "opcoes", 3000),
});

const subPath = (formData: FormData) =>
  `/donos/segmentos/subsegmentos/${int(formData, "subsegmentoId")}`;

export async function createSegmentoAction(_prev: FormState, formData: FormData) {
  await requireRole("dono");
  return done(await createSegmento(segmentoFields(formData)));
}

export async function updateSegmentoAction(_prev: FormState, formData: FormData) {
  await requireRole("dono");
  return done(await updateSegmento(int(formData, "id"), segmentoFields(formData)));
}

export async function toggleSegmentoAction(_prev: FormState, formData: FormData) {
  await requireRole("dono");
  return done(await setSegmentoAtivo(int(formData, "id"), bool(formData, "ativo")));
}

export async function toggleAprovacaoEtapaAction(_prev: FormState, formData: FormData) {
  await requireRole("dono");
  return done(await setSegmentoExigeAprovacaoEtapa(int(formData, "id"), bool(formData, "exige")));
}

export async function moveSegmentoAction(_prev: FormState, formData: FormData) {
  await requireRole("dono");
  const direction = str(formData, "direction", 5) === "up" ? "up" : "down";
  return done(await move("segmento", int(formData, "id"), direction));
}

export async function createSubsegmentoAction(_prev: FormState, formData: FormData) {
  await requireRole("dono");
  return done(await createSubsegmento(int(formData, "segmentoId"), segmentoFields(formData)));
}

export async function updateSubsegmentoAction(_prev: FormState, formData: FormData) {
  await requireRole("dono");
  return done(await updateSubsegmento(int(formData, "id"), segmentoFields(formData)), [
    `/donos/segmentos/subsegmentos/${int(formData, "id")}`,
  ]);
}

export async function toggleSubsegmentoAction(_prev: FormState, formData: FormData) {
  await requireRole("dono");
  return done(await setSubsegmentoAtivo(int(formData, "id"), bool(formData, "ativo")), [
    `/donos/segmentos/subsegmentos/${int(formData, "id")}`,
  ]);
}

export async function moveSubsegmentoAction(_prev: FormState, formData: FormData) {
  await requireRole("dono");
  const direction = str(formData, "direction", 5) === "up" ? "up" : "down";
  return done(await move("subsegmento", int(formData, "id"), direction));
}

export async function createPerguntaAction(_prev: FormState, formData: FormData) {
  await requireRole("dono");
  return done(await createPergunta(int(formData, "subsegmentoId"), perguntaFields(formData)), [
    subPath(formData),
  ]);
}

export async function updatePerguntaAction(_prev: FormState, formData: FormData) {
  await requireRole("dono");
  return done(await updatePergunta(int(formData, "id"), perguntaFields(formData)), [
    subPath(formData),
  ]);
}

export async function togglePerguntaAction(_prev: FormState, formData: FormData) {
  await requireRole("dono");
  return done(await setPerguntaAtiva(int(formData, "id"), bool(formData, "ativa")), [
    subPath(formData),
  ]);
}

export async function movePerguntaAction(_prev: FormState, formData: FormData) {
  await requireRole("dono");
  const direction = str(formData, "direction", 5) === "up" ? "up" : "down";
  return done(await move("pergunta", int(formData, "id"), direction), [subPath(formData)]);
}
