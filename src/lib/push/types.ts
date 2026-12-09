/** Aparelho inscrito (o que o navegador devolve em pushManager.subscribe). */
export type PushDestino = { endpoint: string; p256dh: string; auth: string };

/** O que o service worker (public/sw.js) mostra. `url` é sempre um caminho do app. */
export type PushPayload = { title: string; body: string; url: string; tag?: string };

/**
 * - ok: entregue ao serviço de push do navegador;
 * - expirada: o aparelho cancelou ou a inscrição venceu (404/410), apagar;
 * - erro: falha passageira, tentar no próximo aviso.
 */
export type PushResult =
  { status: "ok" } | { status: "expirada" } | { status: "erro"; erro: string };

/** Toda notificação no celular passa por aqui. Nos testes usa-se o FakePushSender. */
export interface PushSender {
  send(destino: PushDestino, payload: PushPayload): Promise<PushResult>;
}
