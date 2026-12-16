import { getPrisma } from "@/lib/db/prisma";
import { generateToken, hashToken } from "@/lib/tokens";
import { fail, ok, type Result } from "@/server/result";
import { processImage } from "@/server/storage/images";
import { getStorage } from "@/server/storage/storage";

/** Fotos temporárias de quem ainda não criou o pedido. O cookie leva o token; no banco, só o hash. */
export const RASCUNHO_COOKIE = "rascunho_pedido";
export const RASCUNHO_HORAS = 24;
export const MAX_FOTOS_RASCUNHO = 6;
export const RASCUNHOS_POR_IP_HORA = 20;
export const UPLOADS_RASCUNHO_POR_IP_HORA = 40;

/** Lê o token do cookie do pedido (cabeçalho Cookie bruto). */
export function rascunhoTokenFromCookieHeader(header: string | null | undefined): string | null {
  if (!header) return null;
  for (const part of header.split(";")) {
    const [name, ...rest] = part.trim().split("=");
    if (name === RASCUNHO_COOKIE) {
      const value = rest.join("=");
      return value && value.length <= 200 ? value : null;
    }
  }
  return null;
}

/** Valor do Set-Cookie do rascunho (httpOnly, SameSite=Lax, Secure em produção). */
export function rascunhoSetCookie(token: string, expiresAt: Date, secure: boolean): string {
  const maxAge = Math.max(0, Math.floor((expiresAt.getTime() - Date.now()) / 1000));
  return [
    `${RASCUNHO_COOKIE}=${token}`,
    "Path=/",
    `Max-Age=${maxAge}`,
    "HttpOnly",
    "SameSite=Lax",
    secure ? "Secure" : "",
  ]
    .filter(Boolean)
    .join("; ");
}

export async function createRascunho(now = new Date()) {
  const token = generateToken();
  const expiresAt = new Date(now.getTime() + RASCUNHO_HORAS * 60 * 60 * 1000);
  const rascunho = await getPrisma().rascunhoPedido.create({
    data: { tokenHash: hashToken(token), expiresAt },
    select: { id: true },
  });
  return { id: rascunho.id, token, expiresAt };
}

/** Rascunho do cookie, se existir e não tiver vencido. */
export async function findRascunho(token: string | null | undefined, now = new Date()) {
  if (!token) return null;
  return getPrisma().rascunhoPedido.findFirst({
    where: { tokenHash: hashToken(token), expiresAt: { gt: now } },
    select: { id: true, expiresAt: true },
  });
}

export async function listFotosRascunho(rascunhoId: string) {
  return getPrisma().rascunhoFoto.findMany({
    where: { rascunhoId },
    orderBy: { id: "asc" },
    select: { id: true },
  });
}

/** Foto enviada sem sessão: confere que é imagem, regrava sem metadados e guarda com chave privada. */
export async function addFotoRascunho(
  rascunhoId: string,
  file: Buffer,
): Promise<Result<{ id: number }>> {
  const prisma = getPrisma();
  const count = await prisma.rascunhoFoto.count({ where: { rascunhoId } });
  if (count >= MAX_FOTOS_RASCUNHO) return fail(`No máximo ${MAX_FOTOS_RASCUNHO} fotos por pedido.`);
  const image = await processImage(file);
  if (!image) return fail("Envie uma foto (JPG, PNG ou WebP) de até 8 MB.");

  const chave = `rascunhos/${rascunhoId}/${crypto.randomUUID()}.jpg`;
  await getStorage().put(chave, image.body, image.contentType);
  // Conta de novo dentro da transação para não passar do limite com envios em paralelo.
  const created = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "reforma_facil"."rascunho_pedido" WHERE "id" = ${rascunhoId} FOR UPDATE`;
    if ((await tx.rascunhoFoto.count({ where: { rascunhoId } })) >= MAX_FOTOS_RASCUNHO) return null;
    return tx.rascunhoFoto.create({
      data: { rascunhoId, chave, contentType: image.contentType, tamanho: image.size },
      select: { id: true },
    });
  });
  if (!created) {
    await getStorage().delete(chave);
    return fail(`No máximo ${MAX_FOTOS_RASCUNHO} fotos por pedido.`);
  }
  return ok(created);
}

/** Foto do rascunho dono do cookie (outro rascunho: null). */
export async function getFotoRascunho(rascunhoId: string, fotoId: number) {
  return getPrisma().rascunhoFoto.findFirst({
    where: { id: fotoId, rascunhoId },
    select: { id: true, chave: true },
  });
}

export async function deleteFotoRascunho(rascunhoId: string, fotoId: number): Promise<boolean> {
  const foto = await getFotoRascunho(rascunhoId, fotoId);
  if (!foto) return false;
  await getPrisma().rascunhoFoto.delete({ where: { id: foto.id } });
  await getStorage()
    .delete(foto.chave)
    .catch(() => undefined);
  return true;
}

/** Tarefa diária: apaga rascunhos vencidos e os objetos guardados. */
export async function limparRascunhosVencidos(now = new Date()): Promise<number> {
  const prisma = getPrisma();
  const vencidos = await prisma.rascunhoPedido.findMany({
    where: { expiresAt: { lte: now } },
    select: { id: true, fotos: { select: { chave: true } } },
    take: 500,
  });
  const storage = getStorage();
  for (const r of vencidos) {
    for (const foto of r.fotos) await storage.delete(foto.chave).catch(() => undefined);
  }
  if (vencidos.length > 0) {
    await prisma.rascunhoPedido.deleteMany({ where: { id: { in: vencidos.map((r) => r.id) } } });
  }
  return vencidos.length;
}
