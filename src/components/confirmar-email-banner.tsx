"use client";

import { MailCheck } from "lucide-react";
import { useActionState } from "react";
import { reenviarConfirmacaoAction, type ResendState } from "@/app/confirmar-email/actions";
import { Button } from "@/components/ui/button";

const initial: ResendState = { message: null, error: null };

/** Aviso discreto: confirmar o e-mail é opcional e não trava nenhuma ação. */
export function ConfirmarEmailBanner({ email }: { email: string }) {
  const [state, action, pending] = useActionState(reenviarConfirmacaoAction, initial);
  return (
    <div
      role="status"
      className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-sm"
    >
      <p className="flex min-w-0 items-center gap-2 text-muted-foreground">
        <MailCheck className="size-4 shrink-0" aria-hidden />
        <span>
          {state.error ??
            state.message ??
            `Confirme seu e-mail (${email}) quando puder. Você pode continuar usando o app.`}
        </span>
      </p>
      <form action={action}>
        <Button type="submit" variant="outline" size="sm" disabled={pending}>
          {pending ? "Enviando..." : "Reenviar link"}
        </Button>
      </form>
    </div>
  );
}
