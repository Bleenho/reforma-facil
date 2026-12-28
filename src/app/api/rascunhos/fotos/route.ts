import { getServerEnv } from "@/lib/env";
import {
  addFotoRascunho,
  createRascunho,
  findRascunho,
  listFotosRascunho,
  RASCUNHOS_POR_IP_HORA,
  rascunhoSetCookie,
  rascunhoTokenFromCookieHeader,
  UPLOADS_RASCUNHO_POR_IP_HORA,
} from "@/server/pedidos/rascunhos";
import { consumeRateLimit, rateLimitKey } from "@/server/rate-limit";
import { clientIpFrom } from "@/server/request";
import { MAX_UPLOAD_BYTES } from "@/server/storage/images";
import { readLimited } from "@/server/storage/read-limited";

export const dynamic = "force-dynamic";

const MAX_BODY = MAX_UPLOAD_BYTES + 64 * 1024;
const HORA = 60 * 60 * 1000;

const erro = (mensagem: string, status: number) => Response.json({ erro: mensagem }, { status });

/** Lista as fotos do rascunho do cookie (vazio sem cookie). */
export async function GET(request: Request) {
  const rascunho = await findRascunho(rascunhoTokenFromCookieHeader(request.headers.get("cookie")));
  const fotos = rascunho ? await listFotosRascunho(rascunho.id) : [];
  return Response.json(
    { fotos: fotos.map((f) => f.id) },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/**
 * Foto enviada sem sessão, antes de existir pedido. Fica ligada a um rascunho
 * temporário (cookie httpOnly, 24 horas). Uma foto por requisição, até 8 MB,
 * só imagem, no máximo 6 por rascunho e limites por IP.
 */
export async function POST(request: Request) {
  const ip = clientIpFrom(request.headers);
  const declared = Number(request.headers.get("content-length"));
  if (!Number.isFinite(declared) || declared <= 0)
    return erro("Tamanho do envio não informado.", 411);
  if (declared > MAX_BODY) return erro("Foto grande demais (até 8 MB).", 413);
  if (
    !(await consumeRateLimit(
      rateLimitKey("rascunho:upload:ip", ip),
      UPLOADS_RASCUNHO_POR_IP_HORA,
      HORA,
    ))
  ) {
    return erro("Muitas fotos em pouco tempo. Espere um pouco.", 429);
  }

  let rascunho = await findRascunho(rascunhoTokenFromCookieHeader(request.headers.get("cookie")));
  let novo: { token: string; expiresAt: Date } | null = null;
  if (!rascunho) {
    if (
      !(await consumeRateLimit(rateLimitKey("rascunho:novo:ip", ip), RASCUNHOS_POR_IP_HORA, HORA))
    ) {
      return erro("Muitos envios em pouco tempo. Espere um pouco.", 429);
    }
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

  if (!rascunho) {
    const created = await createRascunho();
    rascunho = { id: created.id, expiresAt: created.expiresAt };
    novo = created;
  }
  const result = await addFotoRascunho(rascunho.id, Buffer.from(await file.arrayBuffer()));
  if (!result.ok) return erro(result.error, 400);

  const headers = new Headers();
  if (novo) {
    headers.append(
      "Set-Cookie",
      rascunhoSetCookie(novo.token, novo.expiresAt, getServerEnv().NODE_ENV === "production"),
    );
  }
  return Response.json({ id: result.data.id }, { status: 201, headers });
}
