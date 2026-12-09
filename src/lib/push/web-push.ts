import { sendNotification, WebPushError } from "web-push";
import { isPushServiceUrl } from "./hosts";
import type { PushDestino, PushPayload, PushResult, PushSender } from "./types";

type Vapid = { subject: string; publicKey: string; privateKey: string };

/** Envio real pelo protocolo Web Push (conteúdo criptografado para o aparelho). */
export class WebPushSender implements PushSender {
  constructor(private readonly vapid: Vapid) {}

  async send(destino: PushDestino, payload: PushPayload): Promise<PushResult> {
    // Segunda barreira: nunca faz POST fora dos serviços de push (a inscrição sai).
    if (!isPushServiceUrl(destino.endpoint)) return { status: "expirada" };
    try {
      await sendNotification(
        { endpoint: destino.endpoint, keys: { p256dh: destino.p256dh, auth: destino.auth } },
        JSON.stringify(payload),
        // Aviso antigo não serve: se o aparelho ficar 1 dia desligado, descarta.
        { vapidDetails: this.vapid, TTL: 24 * 60 * 60, urgency: "high", timeout: 10_000 },
      );
      return { status: "ok" };
    } catch (error) {
      if (error instanceof WebPushError && (error.statusCode === 404 || error.statusCode === 410)) {
        return { status: "expirada" };
      }
      const status = error instanceof WebPushError ? ` (${error.statusCode})` : "";
      const message = error instanceof Error ? error.message : "falha";
      return { status: "erro", erro: `${message}${status}`.slice(0, 200) };
    }
  }
}
