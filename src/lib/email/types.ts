export type EmailMessage = {
  to: string;
  subject: string;
  text: string;
  html?: string;
};

/** Todo e-mail do app passa por aqui. Nos testes usa-se o FakeEmailSender. */
export interface EmailSender {
  send(message: EmailMessage): Promise<{ id: string | null }>;
}
