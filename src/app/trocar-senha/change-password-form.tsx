"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form-message";
import { PasswordField } from "@/components/password-field";
import { Button } from "@/components/ui/button";
import { changePasswordAction, type ChangePasswordState } from "./actions";

const initial: ChangePasswordState = { error: null };

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState(changePasswordAction, initial);
  return (
    <form action={action} className="grid gap-4">
      <FormMessage error={state.error} />
      <PasswordField name="currentPassword" label="Senha atual" autoComplete="current-password" />
      <PasswordField
        name="newPassword"
        label="Nova senha"
        autoComplete="new-password"
        hint="Pelo menos 10 caracteres, diferente da senha atual."
      />
      <PasswordField
        name="confirmPassword"
        label="Repita a nova senha"
        autoComplete="new-password"
      />
      <Button type="submit" disabled={pending} className="h-11 text-base">
        {pending ? "Salvando..." : "Salvar nova senha"}
      </Button>
    </form>
  );
}
