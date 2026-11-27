"use client";

import { useActionState, useState } from "react";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { whatsappUrl } from "@/lib/br";
import { createInviteAction, type InviteState } from "./actions";

const LABEL: Record<string, string> = {
  pendente: "Convite enviado, aguardando o prestador.",
  expirado: "O último convite venceu. Gere um novo.",
  usado: "O prestador já aceitou o convite e criou a senha.",
  revogado: "O último convite foi cancelado. Gere um novo.",
};

/**
 * Gera o convite e mostra o link (só logo depois de gerar), com botões para
 * copiar e mandar pelo WhatsApp.
 */
export function InvitePanel({
  prestadorId,
  nome,
  telefone,
  status,
  hasPassword,
  active,
}: {
  prestadorId: number;
  nome: string;
  telefone: string;
  status: string | null;
  hasPassword: boolean;
  active: boolean;
}) {
  const [state, action, pending] = useActionState<InviteState, FormData>(createInviteAction, {
    error: null,
  });
  const [copied, setCopied] = useState(false);

  if (hasPassword) {
    return <p className="text-sm">{LABEL.usado}</p>;
  }

  const message = state.link
    ? `Olá, ${nome}! Você foi cadastrado como prestador no Reforma Rápida Brasil. Abra o link para criar sua senha (vale por 1 dia): ${state.link}`
    : "";

  return (
    <div className="grid gap-3">
      {status ? <p className="text-sm">{LABEL[status]}</p> : null}
      <FormMessage error={state.error} />
      {state.link ? (
        <div className="grid gap-3 rounded-xl bg-muted/60 p-3">
          <p className="text-sm font-medium">Link do convite (aparece só agora):</p>
          <p className="break-all font-mono text-sm" data-testid="link-convite">
            {state.link}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              variant="outline"
              className="min-h-11"
              onClick={async () => {
                await navigator.clipboard.writeText(state.link!);
                setCopied(true);
              }}
            >
              {copied ? "Copiado!" : "Copiar link"}
            </Button>
            <Button asChild className="min-h-11">
              <a href={whatsappUrl(telefone, message)} target="_blank" rel="noopener noreferrer">
                Enviar pelo WhatsApp
              </a>
            </Button>
          </div>
        </div>
      ) : null}
      {active ? (
        <form action={action}>
          <input type="hidden" name="id" value={prestadorId} />
          <Button
            type="submit"
            disabled={pending}
            className="min-h-11"
            variant={state.link ? "outline" : "default"}
          >
            {pending ? "Gerando..." : state.link || status ? "Gerar novo convite" : "Gerar convite"}
          </Button>
        </form>
      ) : (
        <p className="text-sm text-muted-foreground">Reative o prestador para convidar.</p>
      )}
    </div>
  );
}
