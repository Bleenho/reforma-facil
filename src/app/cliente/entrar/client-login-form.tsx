"use client";

import { createAuthClient } from "better-auth/react";
import { useActionState, useState } from "react";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { magicLinkAction, type MagicLinkState } from "./actions";

const authClient = createAuthClient();

export function ClientLoginForm({ next, googleEnabled }: { next: string; googleEnabled: boolean }) {
  const [state, action, pending] = useActionState<MagicLinkState, FormData>(magicLinkAction, {
    message: null,
    error: null,
  });
  const [googleError, setGoogleError] = useState<string | null>(null);
  const [googlePending, setGooglePending] = useState(false);

  return (
    <div className="grid gap-6">
      {googleEnabled ? (
        <>
          <FormMessage error={googleError} />
          <Button
            type="button"
            variant="outline"
            className="h-12 text-base"
            disabled={googlePending}
            onClick={async () => {
              setGooglePending(true);
              setGoogleError(null);
              const { error } = await authClient.signIn.social({
                provider: "google",
                callbackURL: next,
                errorCallbackURL: "/cliente/entrar?erro=google",
              });
              if (error) {
                setGoogleError("Não deu para entrar com o Google agora. Tente pelo e-mail.");
                setGooglePending(false);
              }
            }}
          >
            {googlePending ? "Abrindo o Google..." : "Entrar com Google"}
          </Button>
          <p className="text-center text-sm text-muted-foreground">ou receba um link no e-mail</p>
        </>
      ) : null}

      <form action={action} className="grid gap-4">
        <FormMessage error={state.error} success={state.message} />
        <input type="hidden" name="next" value={next} />
        <div className="grid gap-2">
          <Label htmlFor="email">Seu e-mail</Label>
          <Input
            id="email"
            name="email"
            type="email"
            required
            autoComplete="email"
            inputMode="email"
            maxLength={254}
            className="h-12 text-base"
          />
        </div>
        <Button type="submit" disabled={pending} className="h-12 text-base">
          {pending ? "Enviando..." : "Receber link para entrar"}
        </Button>
      </form>
    </div>
  );
}
