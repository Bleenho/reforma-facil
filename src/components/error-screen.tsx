"use client";

import { TriangleAlert } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Erro inesperado: mensagem simples e botão para tentar de novo (sem detalhes técnicos). */
export function ErrorScreen({ reset }: { reset: () => void }) {
  return (
    <div
      role="alert"
      className="mx-auto grid max-w-md justify-items-center gap-4 px-4 py-12 text-center"
    >
      <span className="flex size-14 items-center justify-center rounded-full bg-warning/10 text-warning">
        <TriangleAlert className="size-7" aria-hidden />
      </span>
      <h1 className="text-xl font-bold">Algo deu errado</h1>
      <p className="text-muted-foreground">
        Não conseguimos carregar esta tela agora. Tente de novo em instantes.
      </p>
      <Button onClick={() => reset()} className="h-11">
        Tentar de novo
      </Button>
    </div>
  );
}
