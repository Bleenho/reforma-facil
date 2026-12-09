import { getServerEnv } from "@/lib/env";
import { FakePushSender } from "./fake";
import type { PushSender } from "./types";
import { WebPushSender } from "./web-push";

export type { PushDestino, PushPayload, PushResult, PushSender } from "./types";
export { FakePushSender } from "./fake";
export { isPushServiceUrl } from "./hosts";

let sender: PushSender | null | undefined;

/** Chave pública VAPID (vai para o navegador), ou null se as notificações estão desligadas. */
export function getPushPublicKey(): string | null {
  const env = getServerEnv();
  return env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.VAPID_SUBJECT
    ? env.VAPID_PUBLIC_KEY
    : null;
}

/**
 * Envio de notificações no celular.
 * - Em teste: fake em memória.
 * - Com VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY e VAPID_SUBJECT: Web Push.
 * - Sem elas: null (notificações desligadas, nada é enviado).
 */
export function getPushSender(): PushSender | null {
  if (sender !== undefined) return sender;
  const env = getServerEnv();
  if (env.NODE_ENV === "test") {
    sender = new FakePushSender();
  } else if (env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY && env.VAPID_SUBJECT) {
    sender = new WebPushSender({
      subject: env.VAPID_SUBJECT,
      publicKey: env.VAPID_PUBLIC_KEY,
      privateKey: env.VAPID_PRIVATE_KEY,
    });
  } else {
    sender = null;
  }
  return sender;
}

/** Só para testes: troca o envio (ex.: um FakePushSender inspecionável, ou null = desligado). */
export function setPushSenderForTests(next: PushSender | null | undefined) {
  sender = next;
}
