"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormMessage } from "@/components/form-message";
import { PasswordField } from "@/components/password-field";
import { Button } from "@/components/ui/button";
import { acceptInviteAction, type AcceptState } from "./actions";

export function AcceptForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState<AcceptState, FormData>(acceptInviteAction, {
    error: null,
    done: false,
  });
  if (state.done) {
    return (
      <div className="grid gap-4">
        <FormMessage success="Senha criada! Agora entre com seu e-mail e a senha nova." />
        <Button asChild className="h-11 text-base">
          <Link href="/entrar">Entrar</Link>
        </Button>
      </div>
    );
  }
  return (
    <form action={action} className="grid gap-4">
      <FormMessage error={state.error} />
      <input type="hidden" name="token" value={token} />
      <PasswordField
        name="password"
        label="Crie uma senha"
        autoComplete="new-password"
        hint="Pelo menos 10 caracteres."
      />
      <PasswordField name="confirmPassword" label="Repita a senha" autoComplete="new-password" />
      <Button type="submit" disabled={pending} className="h-11 text-base">
        {pending ? "Salvando..." : "Criar senha"}
      </Button>
    </form>
  );
}
