import { Prisma } from "@/generated/prisma/client";
import type { z } from "zod";

/** Resultado das operações chamadas pelas telas: sucesso ou erro em português. */
export type Result<T = undefined> = { ok: true; data: T } | { ok: false; error: string };

export const ok = <T>(data: T): Result<T> => ({ ok: true, data });
export const fail = (error: string): { ok: false; error: string } => ({ ok: false, error });

/** Primeira mensagem de validação do zod. */
export function zodError(error: z.ZodError): { ok: false; error: string } {
  return fail(error.issues[0]?.message ?? "Dados inválidos.");
}

export function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

export function isNotFound(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2025";
}
