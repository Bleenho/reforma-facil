import { getPrisma } from "@/lib/db/prisma";
import { getPushSender, type PushPayload } from "@/lib/push";
import type { TipoAviso } from "./avisos";

/** Título curto da notificação; o texto do aviso vai no corpo. */
const TITULO: Record<TipoAviso, string> = {
  pedido_novo: "Pedido novo",
  pedido_pego: "Seu pedido foi aceito",
  pedido_solto: "Pedido liberado",
  pedido_cancelado: "Pedido cancelado",
  mensagem: "Nova mensagem",
  visita: "Visita",
  orcamento_recebido: "Orçamento recebido",
  contraproposta: "Contraproposta",
  orcamento_resposta: "Resposta ao orçamento",
  orcamento_recusado: "Orçamento recusado",
  negocio_fechado: "Negócio fechado",
  servico_alterado: "Serviço alterado",
  servico_concluido: "Serviço concluído",
  pedir_avaliacao: "Conte como foi",
  lembrete_avaliacao: "Conte como foi",
  nova_avaliacao: "Nova avaliação",
};

export function tituloDoAviso(tipo: string): string {
  return TITULO[tipo as TipoAviso] ?? "De Forma Rápida";
}

/**
 * Manda a notificação para todos os aparelhos inscritos do usuário. Apaga as
 * inscrições que o navegador diz que venceram. Nunca lança erro.
 * Devolve quantos aparelhos receberam.
 */
export async function sendPushToUser(userId: string, payload: PushPayload): Promise<number> {
  const sender = getPushSender();
  if (!sender) return 0;
  const prisma = getPrisma();
  try {
    const inscricoes = await prisma.pushInscricao.findMany({
      where: { userId },
      select: { id: true, endpoint: true, p256dh: true, auth: true },
    });
    let entregues = 0;
    const vencidas: number[] = [];
    const usadas: number[] = [];
    for (const inscricao of inscricoes) {
      const result = await sender.send(inscricao, payload);
      if (result.status === "ok") {
        entregues++;
        usadas.push(inscricao.id);
      } else if (result.status === "expirada") {
        vencidas.push(inscricao.id);
      }
    }
    if (vencidas.length) await prisma.pushInscricao.deleteMany({ where: { id: { in: vencidas } } });
    if (usadas.length) {
      await prisma.pushInscricao.updateMany({
        where: { id: { in: usadas } },
        data: { usadaEm: new Date() },
      });
    }
    return entregues;
  } catch (error) {
    console.error("[push] falha ao enviar", error instanceof Error ? error.message : error);
    return 0;
  }
}

/**
 * Notificação no celular de um aviso (o mesmo texto que aparece no sininho).
 * Nunca lança erro: falha no push não derruba a ação que gerou o aviso.
 */
export async function sendAvisoPush(avisoId: number): Promise<number> {
  if (!getPushSender()) return 0;
  try {
    return await sendAvisoPushOrThrow(avisoId);
  } catch (error) {
    console.error("[push] falha no aviso", avisoId, error instanceof Error ? error.message : error);
    return 0;
  }
}

async function sendAvisoPushOrThrow(avisoId: number): Promise<number> {
  const prisma = getPrisma();
  const aviso = await prisma.aviso.findUnique({
    where: { id: avisoId },
    select: {
      id: true,
      tipo: true,
      texto: true,
      link: true,
      pedidoId: true,
      pushEnviadoEm: true,
      destinatarioId: true,
      destinatario: { select: { active: true } },
    },
  });
  if (!aviso || aviso.pushEnviadoEm || !aviso.destinatario.active) return 0;
  const entregues = await sendPushToUser(aviso.destinatarioId, {
    title: tituloDoAviso(aviso.tipo),
    body: aviso.texto,
    url: aviso.link,
    tag: aviso.pedidoId ? `pedido-${aviso.pedidoId}` : `aviso-${aviso.id}`,
  });
  if (entregues > 0) {
    await prisma.aviso.update({ where: { id: aviso.id }, data: { pushEnviadoEm: new Date() } });
  }
  return entregues;
}
