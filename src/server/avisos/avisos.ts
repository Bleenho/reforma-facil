import { after } from "next/server";
import { getEmailSender } from "@/lib/email";
import { getPrisma } from "@/lib/db/prisma";
import { getServerEnv } from "@/lib/env";
import { sendAvisoPush } from "./push";

export type TipoAviso =
  | "pedido_novo"
  | "pedido_pego"
  | "pedido_solto"
  | "pedido_cancelado"
  | "mensagem"
  | "visita"
  | "orcamento_recebido"
  | "contraproposta"
  | "orcamento_resposta"
  | "orcamento_recusado"
  | "negocio_fechado"
  | "servico_alterado"
  | "servico_concluido"
  | "pedir_avaliacao"
  | "lembrete_avaliacao"
  | "nova_avaliacao";

export type NovoAviso = {
  destinatarioId: string;
  tipo: TipoAviso;
  pedidoId?: number | null;
  texto: string;
  /** Caminho no app (ex.: /cliente/pedidos/12). */
  link: string;
  /** Mesma chave = mesmo aviso (não repete). */
  chave?: string;
  /** false: só no app, sem e-mail. */
  email?: boolean;
};

/** Uma linha só, sem caracteres de controle (o texto vai no assunto do e-mail). */
export function cleanLine(text: string): string {
  let out = "";
  for (const ch of text) out += ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127 ? " " : ch;
  return out.replace(/\s+/g, " ").trim();
}

/** Roda depois da resposta quando há requisição; senão (testes, scripts), na hora. */
async function later(task: () => Promise<void>) {
  try {
    after(task);
  } catch {
    await task();
  }
}

/**
 * Avisos da negociação: todo evento vira aviso no app, mas o e-mail do mesmo
 * tipo, pedido e destinatário sai no máximo 1 vez a cada 10 minutos (contra
 * enxurrada de e-mails; a ação em si também tem limite por usuário).
 */
const EMAIL_THROTTLED: ReadonlySet<TipoAviso> = new Set([
  "visita",
  "servico_alterado",
  "orcamento_recebido",
  "contraproposta",
  "orcamento_resposta",
]);
const EMAIL_THROTTLE_MS = 10 * 60 * 1000;

/**
 * Cria os avisos no app e manda os e-mails (Resend). Falha no e-mail não
 * derruba a ação de origem: fica registrada no aviso para reenviar depois.
 */
export async function notify(avisos: NovoAviso[]): Promise<number[]> {
  const prisma = getPrisma();
  const ids: number[] = [];
  for (const aviso of avisos) {
    try {
      let email = aviso.email !== false;
      // A notificação no celular sai para todo aviso, com o mesmo limite de 10 min do e-mail.
      let push = true;
      if (EMAIL_THROTTLED.has(aviso.tipo) && aviso.pedidoId) {
        const same = {
          destinatarioId: aviso.destinatarioId,
          pedidoId: aviso.pedidoId,
          tipo: aviso.tipo,
        };
        const since = new Date(Date.now() - EMAIL_THROTTLE_MS);
        if (email) {
          email =
            (await prisma.aviso.count({ where: { ...same, emailEnviadoEm: { gt: since } } })) === 0;
        }
        push =
          (await prisma.aviso.count({ where: { ...same, pushEnviadoEm: { gt: since } } })) === 0;
      }
      const created = await prisma.aviso.create({
        data: {
          destinatarioId: aviso.destinatarioId,
          tipo: aviso.tipo,
          pedidoId: aviso.pedidoId ?? null,
          texto: cleanLine(aviso.texto).slice(0, 300),
          link: aviso.link,
          chave: aviso.chave ?? null,
        },
        select: { id: true },
      });
      ids.push(created.id);
      if (email) await later(async () => void (await sendAvisoEmail(created.id)));
      if (push) await later(async () => void (await sendAvisoPush(created.id)));
    } catch (error) {
      // Chave repetida: o aviso já existe (idempotente).
      if ((error as { code?: string }).code !== "P2002") throw error;
    }
  }
  return ids;
}

/** Envia o e-mail de um aviso e registra o resultado (pode ser chamado de novo para reenviar). */
export async function sendAvisoEmail(avisoId: number): Promise<boolean> {
  const prisma = getPrisma();
  const aviso = await prisma.aviso.findUnique({
    where: { id: avisoId },
    select: {
      texto: true,
      link: true,
      emailEnviadoEm: true,
      destinatario: { select: { email: true, name: true, active: true } },
    },
  });
  if (!aviso || aviso.emailEnviadoEm || !aviso.destinatario.active) return false;
  const url = `${getServerEnv().APP_URL}${aviso.link}`;
  try {
    await getEmailSender().send({
      to: aviso.destinatario.email,
      subject: `${aviso.texto.slice(0, 80)} | De Forma Rápida`,
      text: [`Olá, ${aviso.destinatario.name}.`, "", aviso.texto, "", `Veja no app: ${url}`].join(
        "\n",
      ),
    });
    await prisma.aviso.update({
      where: { id: avisoId },
      data: { emailEnviadoEm: new Date(), emailErro: null },
    });
    return true;
  } catch (error) {
    await prisma.aviso.update({
      where: { id: avisoId },
      data: { emailErro: (error instanceof Error ? error.message : "falha").slice(0, 200) },
    });
    return false;
  }
}

/** Reenvia os e-mails que falharam (para um job ou botão). */
export async function retryFailedEmails(limit = 50) {
  const failed = await getPrisma().aviso.findMany({
    where: { emailEnviadoEm: null, emailErro: { not: null } },
    orderBy: { createdAt: "asc" },
    take: limit,
    select: { id: true },
  });
  let sent = 0;
  for (const { id } of failed) if (await sendAvisoEmail(id)) sent++;
  return sent;
}

// ---------------------------- Leitura ----------------------------

export async function countUnread(userId: string) {
  return getPrisma().aviso.count({ where: { destinatarioId: userId, lidaEm: null } });
}

export async function listAvisos(userId: string, take = 50) {
  return getPrisma().aviso.findMany({
    where: { destinatarioId: userId },
    orderBy: { createdAt: "desc" },
    take,
    select: { id: true, tipo: true, texto: true, link: true, lidaEm: true, createdAt: true },
  });
}

/** Marca como lido(s) — só os avisos do próprio usuário. */
export async function markRead(userId: string, avisoId?: number) {
  await getPrisma().aviso.updateMany({
    where: { destinatarioId: userId, lidaEm: null, ...(avisoId ? { id: avisoId } : {}) },
    data: { lidaEm: new Date() },
  });
}

/** Marca como lidos os avisos de certos tipos de um pedido (ex.: pedido de avaliação depois de avaliar). */
export async function markReadByTipo(userId: string, pedidoId: number, tipos: TipoAviso[]) {
  await getPrisma().aviso.updateMany({
    where: { destinatarioId: userId, pedidoId, tipo: { in: tipos }, lidaEm: null },
    data: { lidaEm: new Date() },
  });
}
