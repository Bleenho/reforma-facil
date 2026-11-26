import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { readDevMailbox } from "@/lib/email/dev-mailbox";

export const metadata: Metadata = { title: "E-mails de desenvolvimento", robots: "noindex" };
export const dynamic = "force-dynamic";

/** Só existe em desenvolvimento: mostra os e-mails que o app teria enviado. */
export default async function DevEmailsPage() {
  if (process.env.NODE_ENV !== "development") notFound();
  const emails = await readDevMailbox();
  return (
    <main className="mx-auto grid max-w-3xl gap-4 px-4 py-8">
      <h1 className="text-2xl font-bold">E-mails de desenvolvimento</h1>
      <p className="text-sm text-muted-foreground">
        Só aparece rodando local, sem chave do Resend. Os links abaixo funcionam neste computador.
      </p>
      {emails.length === 0 ? <p>Nenhum e-mail ainda.</p> : null}
      <ul className="grid gap-4">
        {emails.map((email) => (
          <li key={email.id} className="rounded-lg border p-4" data-testid="dev-email">
            <p className="text-sm text-muted-foreground">
              {new Date(email.sentAt).toLocaleString("pt-BR")} · para {email.to}
            </p>
            <p className="font-semibold">{email.subject}</p>
            <pre className="mt-2 whitespace-pre-wrap break-words text-sm">{email.text}</pre>
          </li>
        ))}
      </ul>
    </main>
  );
}
