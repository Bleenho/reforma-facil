"use client";

import Link from "next/link";
import { useState } from "react";
import { cn } from "@/lib/utils";

type Catalog = {
  slug: string;
  nome: string;
  descricao: string | null;
  subsegmentos: { slug: string; nome: string; descricao: string | null }[];
}[];

/** Escolha do segmento e depois do subsegmento; leva ao pedido de orçamento. */
export function SegmentPicker({ catalog }: { catalog: Catalog }) {
  const [selected, setSelected] = useState<string | null>(null);
  const segmento = catalog.find((s) => s.slug === selected) ?? null;

  if (catalog.length === 0) {
    return <p className="text-center text-muted-foreground">Ainda não há serviços disponíveis.</p>;
  }

  return (
    <div className="grid gap-6">
      <section aria-labelledby="titulo-segmentos">
        <h2 id="titulo-segmentos" className="mb-3 text-lg font-semibold">
          1. Que tipo de serviço você precisa?
        </h2>
        <ul className="grid grid-cols-2 gap-3">
          {catalog.map((s) => (
            <li key={s.slug}>
              <button
                type="button"
                aria-pressed={selected === s.slug}
                onClick={() => setSelected(s.slug)}
                className={cn(
                  "flex min-h-16 w-full items-center justify-center rounded-xl border-2 px-3 py-3 text-center text-base font-medium",
                  selected === s.slug
                    ? "border-primary bg-primary text-primary-foreground"
                    : "hover:bg-accent",
                )}
              >
                {s.nome}
              </button>
            </li>
          ))}
        </ul>
      </section>

      {segmento ? (
        <section aria-labelledby="titulo-subsegmentos">
          <h2 id="titulo-subsegmentos" className="mb-3 text-lg font-semibold">
            2.{" "}
            {segmento.subsegmentos.length > 0
              ? `Qual serviço de ${segmento.nome.toLowerCase()}?`
              : segmento.nome}
          </h2>
          {segmento.subsegmentos.length === 0 ? (
            <p className="text-muted-foreground">Ainda não há opções disponíveis aqui.</p>
          ) : (
            <ul className="grid gap-2">
              {segmento.subsegmentos.map((sub) => (
                <li key={sub.slug}>
                  <Link
                    href={`/orcamento?segmento=${encodeURIComponent(segmento.slug)}&subsegmento=${encodeURIComponent(sub.slug)}`}
                    className="flex min-h-14 flex-col justify-center rounded-lg border px-4 py-2 hover:bg-accent"
                  >
                    <span className="text-base font-medium">{sub.nome}</span>
                    {sub.descricao ? (
                      <span className="text-sm text-muted-foreground">{sub.descricao}</span>
                    ) : null}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}
