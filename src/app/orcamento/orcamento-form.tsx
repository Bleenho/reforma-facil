"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { FormMessage } from "@/components/form-message";
import { TextAreaField, TextField } from "@/components/fields";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { createPedidoAction, type CreatePedidoState } from "./actions";
import { resizeImage } from "./resize-image";

type Pergunta = {
  id: number;
  texto: string;
  tipo: "texto_curto" | "texto_longo" | "numero" | "sim_nao" | "opcoes";
  obrigatoria: boolean;
  opcoes: string[];
};

const PRAZOS = [
  { value: "urgente", label: "O quanto antes" },
  { value: "uma_semana", label: "Em até 1 semana" },
  { value: "um_mes", label: "Em até 1 mês" },
  { value: "sem_pressa", label: "Sem pressa" },
];

const MAX_FOTOS = 6;

function PerguntaField({ p }: { p: Pergunta }) {
  const name = `resposta_${p.id}`;
  const label = `${p.texto}${p.obrigatoria ? "" : " (opcional)"}`;
  if (p.tipo === "texto_longo")
    return <TextAreaField name={name} label={label} required={p.obrigatoria} maxLength={1000} />;
  if (p.tipo === "numero") {
    return (
      <TextField
        name={name}
        label={label}
        required={p.obrigatoria}
        inputMode="decimal"
        maxLength={20}
      />
    );
  }
  if (p.tipo === "sim_nao" || p.tipo === "opcoes") {
    const options =
      p.tipo === "sim_nao"
        ? [
            { v: "sim", l: "Sim" },
            { v: "nao", l: "Não" },
          ]
        : p.opcoes.map((o) => ({ v: o, l: o }));
    return (
      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">{label}</legend>
        {options.map((o) => (
          <label key={o.v} className="flex min-h-11 items-center gap-3 rounded-md border px-3">
            <input
              type="radio"
              name={name}
              value={o.v}
              required={p.obrigatoria}
              className="size-5"
            />
            {o.l}
          </label>
        ))}
      </fieldset>
    );
  }
  return <TextField name={name} label={label} required={p.obrigatoria} maxLength={200} />;
}

export function OrcamentoForm({
  subsegmentoId,
  perguntas,
  cidades,
}: {
  subsegmentoId: number;
  perguntas: Pergunta[];
  cidades: { id: number; nome: string; uf: string }[];
}) {
  const router = useRouter();
  const [state, action, pending] = useActionState<CreatePedidoState, FormData>(createPedidoAction, {
    error: null,
  });
  const [fotos, setFotos] = useState<File[]>([]);
  const [fotoErro, setFotoErro] = useState<string | null>(null);
  const [enviandoFotos, setEnviandoFotos] = useState<string | null>(null);

  // Depois de criar o pedido, envia as fotos uma a uma e vai para a confirmação.
  useEffect(() => {
    const pedidoId = state.pedidoId;
    if (!pedidoId) return;
    let cancelled = false;
    (async () => {
      let falhas = 0;
      for (const [i, foto] of fotos.entries()) {
        if (cancelled) return;
        setEnviandoFotos(`Enviando foto ${i + 1} de ${fotos.length}...`);
        try {
          const body = new FormData();
          body.set("foto", await resizeImage(foto), "foto.jpg");
          const res = await fetch(`/api/pedidos/${pedidoId}/fotos`, { method: "POST", body });
          if (!res.ok) falhas++;
        } catch {
          falhas++;
        }
      }
      router.push(
        `/cliente/pedidos/${pedidoId}?enviado=1${falhas ? `&fotos_falharam=${falhas}` : ""}`,
      );
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.pedidoId]);

  const busy = pending || Boolean(state.pedidoId);

  return (
    <form action={action} className="grid gap-5">
      <FormMessage error={state.error} />
      <input type="hidden" name="subsegmentoId" value={subsegmentoId} />

      <div className="grid gap-2">
        <Label htmlFor="cidadeId">Cidade</Label>
        <select
          id="cidadeId"
          name="cidadeId"
          required
          defaultValue=""
          className="h-12 w-full rounded-md border border-input bg-transparent px-3 text-base"
        >
          <option value="" disabled>
            Escolha a cidade
          </option>
          {cidades.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}/{c.uf}
            </option>
          ))}
        </select>
      </div>
      <TextField
        name="bairro"
        label="Bairro"
        required
        maxLength={80}
        autoComplete="address-level3"
      />
      <TextAreaField
        name="descricao"
        label="O que você precisa?"
        required
        maxLength={2000}
        rows={4}
        hint="Conte com suas palavras: o que fazer, tamanho, material, se há urgência."
      />

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-sm font-medium">Para quando?</legend>
        {PRAZOS.map((p) => (
          <label key={p.value} className="flex min-h-11 items-center gap-3 rounded-md border px-3">
            <input type="radio" name="prazo" value={p.value} required className="size-5" />
            {p.label}
          </label>
        ))}
      </fieldset>

      {perguntas.map((p) => (
        <PerguntaField key={p.id} p={p} />
      ))}

      <div className="grid gap-2">
        <Label htmlFor="fotos">Fotos (opcional, até {MAX_FOTOS})</Label>
        <input
          id="fotos"
          type="file"
          accept="image/*"
          multiple
          className="text-base file:mr-3 file:h-11 file:rounded-md file:border file:bg-muted file:px-3"
          onChange={(e) => {
            const chosen = Array.from(e.target.files ?? []).filter(
              (f) => f.type.startsWith("image/") || f.name.match(/\.(heic|heif)$/i),
            );
            setFotoErro(
              chosen.length > MAX_FOTOS
                ? `Escolha no máximo ${MAX_FOTOS} fotos. Ficaram as ${MAX_FOTOS} primeiras.`
                : null,
            );
            setFotos(chosen.slice(0, MAX_FOTOS));
          }}
        />
        <p className="text-sm text-muted-foreground">
          {fotos.length > 0
            ? `${fotos.length} foto(s) escolhida(s).`
            : "Tire fotos do local ou escolha da galeria."}{" "}
          Só o prestador que pegar o pedido e os donos veem.
        </p>
        <FormMessage error={fotoErro} />
      </div>

      {enviandoFotos ? (
        <p role="status" className="text-sm font-medium">
          {enviandoFotos}
        </p>
      ) : null}
      <Button type="submit" disabled={busy} className="h-12 text-base">
        {busy ? "Enviando pedido..." : "Pedir orçamento"}
      </Button>
    </form>
  );
}
