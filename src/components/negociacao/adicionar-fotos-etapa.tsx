"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormMessage } from "@/components/form-message";
import { Label } from "@/components/ui/label";
import { resizeImage } from "@/app/orcamento/resize-image";
import { enviarFotosDaEtapa } from "./fotos-etapa";

/** Prestador junta mais fotos a uma etapa que voltou para ajuste. */
export function AdicionarFotosEtapa({ pedidoId, etapaId }: { pedidoId: number; etapaId: number }) {
  const router = useRouter();
  const [status, setStatus] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  return (
    <div className="grid gap-2">
      <Label htmlFor={`mais-fotos-${etapaId}`}>Juntar mais fotos</Label>
      <input
        id={`mais-fotos-${etapaId}`}
        type="file"
        accept="image/*"
        multiple
        className="text-base file:mr-3 file:h-11 file:rounded-md file:border file:bg-white file:px-3"
        onChange={async (e) => {
          const files = Array.from(e.target.files ?? []);
          setErro(null);
          const falhas = await enviarFotosDaEtapa(pedidoId, etapaId, files, resizeImage, setStatus);
          setStatus(null);
          if (falhas) setErro(`${falhas} foto(s) não foram enviadas.`);
          e.target.value = "";
          router.refresh();
        }}
      />
      {status ? (
        <p role="status" className="text-sm">
          {status}
        </p>
      ) : null}
      <FormMessage error={erro} />
    </div>
  );
}
