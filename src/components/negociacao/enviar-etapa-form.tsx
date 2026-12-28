"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState } from "react";
import { type EnviarEtapaState, enviarEtapaAction } from "@/app/negociacao-actions";
import { FormMessage } from "@/components/form-message";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { resizeImage } from "@/app/orcamento/resize-image";
import { MAX_FOTOS_ETAPA_TELA, enviarFotosDaEtapa } from "./fotos-etapa";

/** Prestador envia uma etapa da obra com fotos (até 6) para o cliente aprovar. */
export function EnviarEtapaForm({
  pedidoId,
  negocioId,
  parcelas,
}: {
  pedidoId: number;
  negocioId: number;
  parcelas: { id: number; rotulo: string }[];
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState<EnviarEtapaState, FormData>(enviarEtapaAction, {
    error: null,
  });
  const arquivos = useRef<File[]>([]);
  const [status, setStatus] = useState<string | null>(null);
  const [erroFotos, setErroFotos] = useState<string | null>(null);
  const tratado = useRef<number | undefined>(undefined);

  // Depois de criar a etapa, envia as fotos uma a uma e atualiza a tela.
  useEffect(() => {
    if (!state.etapaId || tratado.current === state.at) return;
    tratado.current = state.at;
    const etapaId = state.etapaId;
    (async () => {
      const falhas = await enviarFotosDaEtapa(
        pedidoId,
        etapaId,
        arquivos.current,
        resizeImage,
        setStatus,
      );
      setStatus(null);
      setErroFotos(falhas ? `${falhas} foto(s) não foram enviadas.` : null);
      arquivos.current = [];
      router.refresh();
    })();
  }, [state, pedidoId, router]);

  return (
    <form action={action} className="grid gap-3" data-testid="enviar-etapa">
      <FormMessage error={state.error ?? erroFotos} />
      <input type="hidden" name="pedidoId" value={pedidoId} />
      <input type="hidden" name="negocioId" value={negocioId} />
      <div className="grid gap-2">
        <Label htmlFor="etapa-descricao">O que foi feito nesta etapa?</Label>
        <Input
          id="etapa-descricao"
          name="descricao"
          required
          maxLength={500}
          className="h-11 text-base"
        />
      </div>
      {parcelas.length > 0 ? (
        <div className="grid gap-2">
          <Label htmlFor="etapa-parcela">Parcela ligada a esta etapa (opcional)</Label>
          <select
            id="etapa-parcela"
            name="parcelaId"
            defaultValue=""
            className="h-11 w-full rounded-lg border border-input bg-card px-3 text-base"
          >
            <option value="">Nenhuma</option>
            {parcelas.map((p) => (
              <option key={p.id} value={p.id}>
                {p.rotulo}
              </option>
            ))}
          </select>
        </div>
      ) : null}
      <div className="grid gap-2">
        <Label htmlFor="etapa-fotos">Fotos da etapa (até {MAX_FOTOS_ETAPA_TELA})</Label>
        <input
          id="etapa-fotos"
          type="file"
          accept="image/*"
          multiple
          className="text-base file:mr-3 file:h-11 file:rounded-md file:border file:bg-white file:px-3"
          onChange={(e) => {
            arquivos.current = Array.from(e.target.files ?? []).slice(0, MAX_FOTOS_ETAPA_TELA);
          }}
        />
      </div>
      {status ? (
        <p role="status" className="text-sm">
          {status}
        </p>
      ) : null}
      <Button type="submit" disabled={pending || Boolean(status)}>
        {pending ? "Enviando..." : "Enviar etapa para aprovação"}
      </Button>
    </form>
  );
}
