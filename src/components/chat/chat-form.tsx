"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { enviarMensagemAction } from "@/app/pedido-actions";
import { ActionForm } from "@/components/action-form";

/** Campo de envio do chat + atualização simples a cada 10 segundos. */
export function ChatForm({ pedidoId, canWrite }: { pedidoId: number; canWrite: boolean }) {
  const router = useRouter();
  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, 10_000);
    return () => clearInterval(timer);
  }, [router]);

  if (!canWrite) return null;
  return (
    <ActionForm
      action={enviarMensagemAction}
      submitLabel="Enviar"
      pendingLabel="Enviando..."
      resetOnSuccess
    >
      <input type="hidden" name="pedidoId" value={pedidoId} />
      <label htmlFor="chat-texto" className="sr-only">
        Mensagem
      </label>
      <textarea
        id="chat-texto"
        name="texto"
        required
        maxLength={1000}
        rows={2}
        placeholder="Escreva sua mensagem"
        className="w-full rounded-xl border border-input bg-card px-3 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50"
      />
    </ActionForm>
  );
}
