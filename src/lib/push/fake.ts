import type { PushDestino, PushPayload, PushResult, PushSender } from "./types";

/** Guarda as notificações em memória. Para testes. */
export class FakePushSender implements PushSender {
  readonly sent: { destino: PushDestino; payload: PushPayload }[] = [];
  /** Endpoints que respondem como expirados (o aparelho cancelou). */
  readonly expiradas = new Set<string>();
  /** Endpoints que falham (erro passageiro). */
  readonly falhando = new Set<string>();

  async send(destino: PushDestino, payload: PushPayload): Promise<PushResult> {
    if (this.expiradas.has(destino.endpoint)) return { status: "expirada" };
    if (this.falhando.has(destino.endpoint)) return { status: "erro", erro: "falha simulada" };
    this.sent.push({ destino, payload });
    return { status: "ok" };
  }

  clear() {
    this.sent.length = 0;
    this.expiradas.clear();
    this.falhando.clear();
  }
}
