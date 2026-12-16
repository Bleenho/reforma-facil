import {
  deleteFotoRascunho,
  findRascunho,
  getFotoRascunho,
  rascunhoTokenFromCookieHeader,
} from "@/server/pedidos/rascunhos";
import { getStorage } from "@/server/storage/storage";

export const dynamic = "force-dynamic";

const notFound = () => Response.json({ erro: "Foto não encontrada." }, { status: 404 });

/** Rascunho dono do cookie e id da foto. Sem o cookie certo: 404 (não revela que a foto existe). */
async function owned(request: Request, params: Promise<{ id: string }>) {
  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  const rascunho = await findRascunho(rascunhoTokenFromCookieHeader(request.headers.get("cookie")));
  if (!rascunho) return null;
  return { rascunhoId: rascunho.id, fotoId: id };
}

/** Entrega a foto temporária só a quem tem o cookie do rascunho. Nunca URL pública. */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const own = await owned(request, params);
  if (!own) return notFound();
  const foto = await getFotoRascunho(own.rascunhoId, own.fotoId);
  if (!foto) return notFound();
  const object = await getStorage().get(foto.chave);
  if (!object) return notFound();
  return new Response(new Uint8Array(object.body), {
    headers: {
      "Content-Type": object.contentType,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const own = await owned(request, params);
  if (!own || !(await deleteFotoRascunho(own.rascunhoId, own.fotoId))) return notFound();
  return new Response(null, { status: 204 });
}
