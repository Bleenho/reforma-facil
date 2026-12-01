import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type { EmailMessage, EmailSender } from "./types";

/** Pasta local (fora do Git) onde ficam os e-mails em desenvolvimento. */
export const DEV_MAILBOX_DIR = join(process.cwd(), process.env.DEV_MAILBOX_DIR ?? ".dev-emails");
const FILE = join(DEV_MAILBOX_DIR, "emails.json");
const MAX_STORED = 50;

export type StoredEmail = EmailMessage & { id: string; sentAt: string };

export async function readDevMailbox(): Promise<StoredEmail[]> {
  try {
    return JSON.parse(await readFile(FILE, "utf8")) as StoredEmail[];
  } catch {
    return [];
  }
}

/**
 * Só para desenvolvimento sem chave do Resend: guarda os e-mails num arquivo
 * local para abrir em /dev/emails. Nunca é usado em produção.
 */
export class DevMailboxEmailSender implements EmailSender {
  async send(message: EmailMessage) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("Caixa de e-mails de desenvolvimento não pode ser usada em produção.");
    }
    const stored: StoredEmail = {
      ...message,
      id: crypto.randomUUID(),
      sentAt: new Date().toISOString(),
    };
    const current = await readDevMailbox();
    await mkdir(DEV_MAILBOX_DIR, { recursive: true });
    await writeFile(FILE, JSON.stringify([stored, ...current].slice(0, MAX_STORED), null, 2));
    console.log(
      `[e-mail de desenvolvimento] para ${message.to}: ${message.subject} (veja em /dev/emails)`,
    );
    return { id: stored.id };
  }
}
