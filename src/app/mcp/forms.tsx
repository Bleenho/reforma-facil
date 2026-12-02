"use client";

import { useActionState } from "react";
import { FormMessage } from "@/components/form-message";
import { PasswordField } from "@/components/password-field";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { mcpConsentAction, mcpLoginAction, type McpFormState } from "./actions";

const initial: McpFormState = { error: null };

export function McpLoginForm({ oauthQuery }: { oauthQuery: string }) {
  const [state, action, pending] = useActionState(mcpLoginAction, initial);
  return (
    <form action={action} className="grid gap-4" noValidate>
      <input type="hidden" name="oauth_query" value={oauthQuery} />
      <FormMessage error={state.error} />
      <div className="grid gap-2">
        <Label htmlFor="email">E-mail</Label>
        <Input id="email" name="email" type="email" required autoComplete="email" maxLength={254} />
      </div>
      <PasswordField name="password" label="Senha" autoComplete="current-password" />
      <Button type="submit" disabled={pending} className="h-11 text-base">
        {pending ? "Entrando..." : "Entrar e continuar"}
      </Button>
    </form>
  );
}

export function McpConsentForm({
  oauthQuery,
  canAuthorize,
}: {
  oauthQuery: string;
  canAuthorize: boolean;
}) {
  const [state, action, pending] = useActionState(mcpConsentAction, initial);
  return (
    <form action={action} className="grid gap-3">
      <input type="hidden" name="oauth_query" value={oauthQuery} />
      <FormMessage error={state.error} />
      {canAuthorize ? (
        <Button
          type="submit"
          name="decisao"
          value="autorizar"
          disabled={pending}
          className="h-11 text-base"
        >
          Autorizar
        </Button>
      ) : null}
      <Button
        type="submit"
        name="decisao"
        value="recusar"
        variant="outline"
        disabled={pending}
        className="h-11 text-base"
      >
        Recusar
      </Button>
    </form>
  );
}
