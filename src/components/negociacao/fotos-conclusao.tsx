"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormMessage } from "@/components/form-message";
import { Label } from "@/components/ui/label";
import { resizeImage } from "@/app/orcamento/resize-image";

/** Prestador envia fotos do serviço feito (opcional, até 6). */
export function FotosConclusao({ pedidoId }: { pedidoId: number }) {
  const router = useRouter();
  const [status, setStatus] = useState<string | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  return (
    <div className="grid gap-2">
      <Label htmlFor="fotos-conclusao">Fotos do serviço feito (opcional)</Label>
      <input
        id="fotos-conclusao"
        type="file"
        accept="image/*"
        multiple
        className="text-base file:mr-3 file:h-11 file:rounded-md file:border file:bg-white file:px-3"
        onChange={async (e) => {
          const files = Array.from(e.target.files ?? []).slice(0, 6);
          setErro(null);
          let falhas = 0;
          for (const [i, file] of files.entries()) {
            setStatus(`Enviando foto ${i + 1} de ${files.length}...`);
            const body = new FormData();
            body.set("foto", await resizeImage(file), "foto.jpg");
            const res = await fetch(`/api/pedidos/${pedidoId}/fotos?etapa=conclusao`, {
              method: "POST",
              body,
            });
            if (!res.ok) falhas++;
          }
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
