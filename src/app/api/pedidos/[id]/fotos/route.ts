import { requireRoleApi } from "@/server/auth/session";
import { addFotoEtapa } from "@/server/orcamento/etapas";
import { addFotoConclusao, addFotoPedido } from "@/server/pedidos/pedidos";
import { consumeRateLimit } from "@/server/rate-limit";
import { MAX_UPLOAD_BYTES } from "@/server/storage/images";
import { readLimited } from "@/server/storage/read-limited";

export const dynamic = "force-dynamic";

const MAX_BODY = MAX_UPLOAD_BYTES + 64 * 1024;
const UPLOADS_POR_HORA = 40;

const erro = (mensagem: string, status: number) => Response.json({ erro: mensagem }, { status });

/**
 * Uma foto por requisição. Cliente: foto do próprio pedido (aberto).
 * Prestador do pedido: foto do serviço feito (`?etapa=conclusao`, serviço agendado)
 * ou de uma etapa da obra (`?etapa=obra&etapaId=`). Fotos sempre privadas.
 */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const query = new URL(request.url).searchParams;
  const conclusao = query.get("etapa") === "conclusao";
  const obra = query.get("etapa") === "obra";
  const etapaId = Number(query.get("etapaId"));
  const auth = await requireRoleApi(request, conclusao || obra ? "prestador" : "cliente");
  if (auth.response) return auth.response;
  if (obra && (!Number.isSafeInteger(etapaId) || etapaId <= 0))
    return erro("Etapa não encontrada.", 404);

  const id = Number((await params).id);
  if (!Number.isSafeInteger(id) || id <= 0) return erro("Pedido não encontrado.", 404);

  const declared = Number(request.headers.get("content-length"));
  if (!Number.isFinite(declared) || declared <= 0)
    return erro("Tamanho do envio não informado.", 411);
  if (declared > MAX_BODY) return erro("Foto grande demais (até 8 MB).", 413);
  if (!(await consumeRateLimit(`upload:user:${auth.user.id}`, UPLOADS_POR_HORA, 60 * 60 * 1000))) {
    return erro("Muitas fotos em pouco tempo. Espere um pouco.", 429);
  }

  const raw = await readLimited(request, MAX_BODY);
  if (!raw) return erro("Foto grande demais (até 8 MB).", 413);

  let file: File | null = null;
  try {
    const form = await new Response(raw, {
      headers: { "content-type": request.headers.get("content-type") ?? "" },
    }).formData();
    const value = form.get("foto");
    file = value instanceof File ? value : null;
  } catch {
    file = null;
  }
  if (!file) return erro("Envie a foto no campo “foto”.", 400);

  const bytes = Buffer.from(await file.arrayBuffer());
  const result = obra
    ? await addFotoEtapa(auth.user, id, etapaId, bytes)
    : conclusao
      ? await addFotoConclusao(auth.user.id, id, bytes)
      : await addFotoPedido(auth.user.id, id, bytes);
  if (!result.ok) {
    const naoAchou =
      result.error === "Pedido não encontrado." || result.error === "Etapa não encontrada.";
    return erro(result.error, naoAchou ? 404 : 400);
  }
  return Response.json({ id: result.data.id }, { status: 201 });
}
