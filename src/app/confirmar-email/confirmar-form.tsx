"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { confirmarEmailAction, type ConfirmState } from "./actions";

const initial: ConfirmState = { error: null, done: false };

export function ConfirmarForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(confirmarEmailAction, initial);
  if (state.done) {
    return (
      <div className="grid gap-4">
        <FormMessage success="E-mail confirmado. Obrigado!" />
        <Button asChild className="h-11 text-base">
          <Link href="/cliente">Ir para o app</Link>
        </Button>
      </div>
    );
  }
  return (
    <form action={action} className="grid gap-4">
      <FormMessage error={state.error} />
      <input type="hidden" name="token" value={token} />
      <Button type="submit" disabled={pending} className="h-11 text-base">
        {pending ? "Confirmando..." : "Confirmar meu e-mail"}
      </Button>
    </form>
  );
}
