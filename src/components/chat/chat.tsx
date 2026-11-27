import type { SessionUser } from "@/server/auth/session";
import { chatAccess, listMensagens } from "@/server/pedidos/fluxo";
import { MessagesSquare } from "lucide-react";
import { cn } from "@/lib/utils";
import { ChatForm } from "./chat-form";

const ROLE_LABEL: Record<string, string> = {
  dono: "Equipe Reforma Rápida Brasil",
  prestador: "Prestador",
  cliente: "Cliente",
};

/** Chat do pedido (texto puro, escapado). Só cliente, prestador que pegou e donos. */
export async function Chat({ user, pedidoId }: { user: SessionUser; pedidoId: number }) {
  const access = await chatAccess(user, pedidoId);
  if (!access.canRead) return null;
  const mensagens = (await listMensagens(user, pedidoId)) ?? [];
  return (
    <section aria-labelledby="titulo-chat" className="panel">
      <h2 id="titulo-chat" className="mb-3 flex items-center gap-2 text-lg font-bold">
        <MessagesSquare className="size-5 text-brand" aria-hidden />
        Conversa
      </h2>
      {mensagens.length === 0 ? (
        <p className="mb-3 text-sm text-muted-foreground">
          {access.canWrite
            ? "Nenhuma mensagem ainda. Mande a primeira!"
            : "A conversa abre quando um prestador pegar o pedido."}
        </p>
      ) : (
        <ol
          className="mb-3 grid max-h-[28rem] gap-2 overflow-y-auto rounded-xl bg-muted/50 p-3"
          aria-live="polite"
        >
          {mensagens.map((m) => {
            const mine = m.autorId === user.id;
            return (
              <li
                key={m.id}
                data-testid="mensagem"
                className={cn(
                  "max-w-[85%] rounded-2xl px-3.5 py-2 shadow-sm",
                  mine
                    ? "ml-auto rounded-br-md bg-primary text-primary-foreground"
                    : "rounded-bl-md border bg-card",
                )}
              >
                <p className="text-xs opacity-80">
                  {mine ? "Você" : `${m.autor.name} · ${ROLE_LABEL[m.autor.role] ?? ""}`} ·{" "}
                  {m.createdAt.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                </p>
                <p className="whitespace-pre-wrap break-words">{m.texto}</p>
              </li>
            );
          })}
        </ol>
      )}
      <ChatForm pedidoId={pedidoId} canWrite={access.canWrite} />
    </section>
  );
}
