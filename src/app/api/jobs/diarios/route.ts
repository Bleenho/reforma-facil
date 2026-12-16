import { timingSafeEqual } from "node:crypto";
import { enviarLembretesAvaliacao } from "@/server/avaliacoes/avaliacoes";
import { retryFailedEmails } from "@/server/avisos/avisos";
import { limparRascunhosVencidos } from "@/server/pedidos/rascunhos";

export const dynamic = "force-dynamic";

function authorized(request: Request): boolean {
  const secret = process.env.JOBS_SECRET ?? "";
  if (secret.length < 32) return false;
  const header = request.headers.get("authorization") ?? "";
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(header);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Tarefas diárias (agendar no Dokploy, 1x por dia):
 *   curl -fsS -X POST -H "Authorization: Bearer $JOBS_SECRET" https://<app>/api/jobs/diarios
 * - lembrete único de avaliação para serviços concluídos sem comentário;
 * - reenvio dos e-mails de aviso que falharam;
 * - limpeza dos rascunhos de pedido vencidos (fotos temporárias).
 */
export async function POST(request: Request) {
  if (!authorized(request)) return Response.json({ erro: "Não autorizado." }, { status: 401 });
  const lembretes = await enviarLembretesAvaliacao();
  const emailsReenviados = await retryFailedEmails();
  const rascunhosApagados = await limparRascunhosVencidos();
  return Response.json({ lembretes, emailsReenviados, rascunhosApagados });
}
