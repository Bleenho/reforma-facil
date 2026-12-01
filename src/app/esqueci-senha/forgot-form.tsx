"use client";

import Link from "next/link";
import { useActionState } from "react";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { forgotPasswordAction, type ForgotState } from "./actions";

const initial: ForgotState = { message: null };

export function ForgotForm() {
  const [state, action, pending] = useActionState(forgotPasswordAction, initial);
  return (
    <form action={action} className="grid gap-4">
      <FormMessage success={state.message} />
      <div className="grid gap-2">
        <Label htmlFor="email">E-mail</Label>
        <Input id="email" name="email" type="email" required autoComplete="email" maxLength={254} />
      </div>
      <Button type="submit" disabled={pending} className="h-11 text-base">
        {pending ? "Enviando..." : "Enviar link"}
      </Button>
      <Link href="/entrar" className="text-center text-sm underline underline-offset-4">
        Voltar para o login
      </Link>
    </form>
  );
}
