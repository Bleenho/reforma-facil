"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form-message";
import { PasswordField } from "@/components/password-field";
import { Button } from "@/components/ui/button";
import type { FormState } from "@/server/form";
import { criarSenhaAction } from "./actions";

const initial: FormState = { error: null };

export function CriarSenhaForm() {
  const [state, action, pending] = useActionState(criarSenhaAction, initial);
  return (
    <form action={action} className="grid gap-4">
      <FormMessage error={state.error} />
      <PasswordField
        name="newPassword"
        label="Nova senha"
        autoComplete="new-password"
        hint="Pelo menos 10 caracteres. Você continua podendo entrar pelo Google ou por link."
      />
      <PasswordField name="confirmPassword" label="Repita a senha" autoComplete="new-password" />
      <Button type="submit" disabled={pending} className="h-11 text-base">
        {pending ? "Salvando..." : "Criar senha"}
      </Button>
    </form>
  );
}
