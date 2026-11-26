"use client";

import { Button } from "@/components/ui/button";

/** Erro inesperado: mensagem simples e botão para tentar de novo (sem detalhes técnicos). */
export default function ErrorPage({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div role="alert" className="mx-auto grid max-w-md gap-4 px-4 py-10 text-center">
      <h1 className="text-xl font-bold">Algo deu errado</h1>
      <p className="text-muted-foreground">
        Não conseguimos carregar esta tela agora. Tente de novo em instantes.
      </p>
      <Button onClick={() => reset()} className="mx-auto h-11">
        Tentar de novo
      </Button>
    </div>
  );
}
