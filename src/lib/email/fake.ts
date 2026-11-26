import type { EmailMessage, EmailSender } from "./types";

/** Guarda os e-mails em memória. Para testes e para desenvolvimento sem chave do Resend. */
export class FakeEmailSender implements EmailSender {
  readonly sent: EmailMessage[] = [];

  async send(message: EmailMessage) {
    this.sent.push(message);
    return { id: `fake-${this.sent.length}` };
  }

  clear() {
    this.sent.length = 0;
  }
}
