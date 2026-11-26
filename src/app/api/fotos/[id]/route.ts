import { getPrisma } from "@/lib/db/prisma";
import { requireRoleApi } from "@/server/auth/session";
import { canViewPedido } from "@/server/pedidos/acesso";
import { getStorage } from "@/server/storage/storage";

export const dynamic = "force-dynamic";

const SIGNED_URL_SECONDS = 60;
const notFound = () => Response.json({ erro: "Foto não encontrada." }, { status: 404 });

/**
 * Entrega uma foto de pedido depois de conferir quem pede: donos (todas),
 * o cliente do pedido e o prestador a quem o pedido cabe. Com R2, redireciona
 * para uma URL assinada que vale 60 segundos; nunca há URL pública.
 */
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  // Exige sessão válida (e troca de senha em dia, para donos e prestadores).
  const auth = await requireRoleApi(request, ["dono", "prestador", "cliente"]);
  if (auth.response) return auth.response;
  const user = auth.user;

  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) return notFound();
  const foto = await getPrisma().pedidoFoto.findUnique({
    where: { id },
    select: { chave: true, pedidoId: true },
  });
  // Mesma resposta para "não existe" e "não é seu": não revela fotos de outros.
  if (!foto || !(await canViewPedido(user, foto.pedidoId))) return notFound();

  const storage = getStorage();
  const headers = { "Cache-Control": "private, no-store", "Referrer-Policy": "no-referrer" };
  const signed = await storage.signedUrl(foto.chave, SIGNED_URL_SECONDS);
  if (signed) return new Response(null, { status: 302, headers: { ...headers, Location: signed } });

  const object = await storage.get(foto.chave);
  if (!object) return notFound();
  return new Response(new Uint8Array(object.body), {
    headers: {
      ...headers,
      "Content-Type": object.contentType,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
