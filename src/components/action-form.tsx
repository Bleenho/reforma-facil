"use client";

import { useActionState, useEffect, useRef } from "react";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { FormState } from "@/server/form";

type Action = (prev: FormState, formData: FormData) => Promise<FormState>;

/**
 * Formulário ligado a uma server action: mostra o erro, desativa o botão
 * enquanto envia e limpa os campos depois do sucesso (se pedido).
 */
export function ActionForm({
  action,
  submitLabel,
  pendingLabel = "Salvando...",
  children,
  className,
  buttonVariant = "default",
  buttonClassName,
  resetOnSuccess = false,
  confirmMessage,
  successMessage,
  onSuccess,
}: {
  action: Action;
  submitLabel: React.ReactNode;
  pendingLabel?: string;
  children?: React.ReactNode;
  className?: string;
  buttonVariant?: "default" | "outline" | "secondary" | "destructive" | "ghost" | "link";
  buttonClassName?: string;
  resetOnSuccess?: boolean;
  confirmMessage?: string;
  successMessage?: string;
  onSuccess?: () => void;
}) {
  const [state, formAction, pending] = useActionState(action, { error: null });
  const ref = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!state.ok) return;
    if (resetOnSuccess) ref.current?.reset();
    onSuccess?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.at]);

  return (
    <form
      ref={ref}
      action={formAction}
      className={cn("grid gap-3", className)}
      onSubmit={(event) => {
        if (confirmMessage && !window.confirm(confirmMessage)) event.preventDefault();
      }}
    >
      <FormMessage error={state.error} success={state.ok ? successMessage : null} />
      {children}
      <Button
        type="submit"
        variant={buttonVariant}
        disabled={pending}
        className={cn("min-h-11", buttonClassName)}
      >
        {pending ? pendingLabel : submitLabel}
      </Button>
    </form>
  );
}
