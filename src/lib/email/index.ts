import { getServerEnv } from "@/lib/env";
import { FakeEmailSender } from "./fake";
import { ResendEmailSender } from "./resend";
import type { EmailSender } from "./types";

export type { EmailMessage, EmailSender } from "./types";
export { FakeEmailSender } from "./fake";

let sender: EmailSender | undefined;

/**
 * Envio de e-mail do app. Resend quando RESEND_API_KEY e EMAIL_FROM existem;
 * em produção sem eles, falha. Em teste e em desenvolvimento sem chave, usa o fake.
 */
export function getEmailSender(): EmailSender {
  if (sender) return sender;
  const env = getServerEnv();
  if (env.NODE_ENV !== "test" && env.RESEND_API_KEY && env.EMAIL_FROM) {
    sender = new ResendEmailSender(env.RESEND_API_KEY, env.EMAIL_FROM);
  } else if (env.NODE_ENV === "production") {
    throw new Error("RESEND_API_KEY e EMAIL_FROM são obrigatórias em produção.");
  } else {
    sender = new FakeEmailSender();
  }
  return sender;
}

/** Só para testes: troca o envio por outro (ex.: um FakeEmailSender inspecionável). */
export function setEmailSenderForTests(next: EmailSender | undefined) {
  sender = next;
}
