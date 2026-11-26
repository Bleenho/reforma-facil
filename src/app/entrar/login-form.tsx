"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormMessage } from "@/components/form-message";
import { PasswordField } from "@/components/password-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loginAction, type LoginState } from "./actions";

const initial: LoginState = { error: null };

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, initial);
  return (
    <form action={action} className="grid gap-4" noValidate>
      <FormMessage error={state.error} />
      <div className="grid gap-2">
        <Label htmlFor="email">E-mail</Label>
        <Input id="email" name="email" type="email" required autoComplete="email" maxLength={254} />
      </div>
      <PasswordField name="password" label="Senha" autoComplete="current-password" />
      <Button type="submit" disabled={pending} className="h-11 text-base">
        {pending ? "Entrando..." : "Entrar"}
      </Button>
      <Link href="/esqueci-senha" className="text-center text-sm underline underline-offset-4">
        Esqueci a senha
      </Link>
    </form>
  );
}
