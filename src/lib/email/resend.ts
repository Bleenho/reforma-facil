import { Resend } from "resend";
import type { EmailMessage, EmailSender } from "./types";

export class ResendEmailSender implements EmailSender {
  private readonly client: Resend;

  constructor(
    apiKey: string,
    private readonly from: string,
  ) {
    this.client = new Resend(apiKey);
  }

  async send(message: EmailMessage) {
    const { data, error } = await this.client.emails.send({
      from: this.from,
      to: message.to,
      subject: message.subject,
      text: message.text,
      ...(message.html ? { html: message.html } : {}),
    });
    if (error) {
      // Sem o conteúdo da mensagem no erro: ela pode ter token de acesso.
      throw new Error(`Falha ao enviar e-mail pelo Resend: ${error.name}`);
    }
    return { id: data?.id ?? null };
  }
}
