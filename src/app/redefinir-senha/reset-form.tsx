"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormMessage } from "@/components/form-message";
import { PasswordField } from "@/components/password-field";
import { Button } from "@/components/ui/button";
import { resetPasswordAction, type ResetState } from "./actions";

const initial: ResetState = { error: null, done: false };

export function ResetForm({ token }: { token: string }) {
  const [state, action, pending] = useActionState(resetPasswordAction, initial);
  if (state.done) {
    return (
      <div className="grid gap-4">
        <FormMessage success="Senha criada. Agora entre com a nova senha." />
        <Button asChild className="h-11 text-base">
          <Link href={state.role === "cliente" ? "/cliente/entrar" : "/entrar"}>
            Ir para o login
          </Link>
        </Button>
      </div>
    );
  }
  return (
    <form action={action} className="grid gap-4">
      <FormMessage error={state.error} />
      <input type="hidden" name="token" value={token} />
      <PasswordField
        name="newPassword"
        label="Nova senha"
        autoComplete="new-password"
        hint="Pelo menos 10 caracteres."
      />
      <PasswordField
        name="confirmPassword"
        label="Repita a nova senha"
        autoComplete="new-password"
      />
      <Button type="submit" disabled={pending} className="h-11 text-base">
        {pending ? "Salvando..." : "Criar nova senha"}
      </Button>
    </form>
  );
}
