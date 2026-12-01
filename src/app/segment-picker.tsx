"use client";

import { ArrowRight, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { segmentVisual, taglineFor } from "@/components/segment-visual";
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
  const subRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!selected) return;
    subRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }, [selected]);

  if (catalog.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed p-6 text-center text-muted-foreground">
        Ainda não há serviços disponíveis.
      </p>
    );
  }

  const visual = segmento ? segmentVisual(segmento.slug) : null;

  return (
    <div className="grid gap-8">
      <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {catalog.map((s) => {
          const v = segmentVisual(s.slug);
          const Icon = v.icon;
          const tagline = taglineFor(s.nome, v);
          const pressed = selected === s.slug;
          return (
            <li key={s.slug}>
              <button
                type="button"
                aria-label={s.nome}
                aria-pressed={pressed}
                onClick={() => setSelected(s.slug)}
                style={{ "--tone": v.tone } as React.CSSProperties}
                className={cn(
                  "card-tone group relative flex h-full min-h-36 w-full flex-col justify-between gap-3 overflow-hidden rounded-2xl border p-3.5 text-left transition-transform sm:p-5",
                  "hover:-translate-y-0.5 focus-visible:ring-[3px] focus-visible:ring-[var(--tone)] focus-visible:outline-none",
                  pressed && "ring-2 ring-[var(--tone)]",
                )}
              >
                <span className="flex flex-col items-start gap-2 sm:flex-row sm:gap-3">
                  {v.logo ? (
                    <Image
                      src={v.logo}
                      alt=""
                      width={192}
                      height={109}
                      className="h-10 w-auto shrink-0 sm:h-12"
                    />
                  ) : (
                    <Icon
                      className="size-9 shrink-0 sm:size-11 text-[var(--tone)] drop-shadow-[0_0_10px_var(--tone)]"
                      aria-hidden
                    />
                  )}
                  <span
                    className="font-display text-xl leading-none font-extrabold sm:text-2xl"
                    aria-hidden
                  >
                    {s.nome}
                    {tagline ? (
                      <span className="block text-[var(--tone)] italic">{tagline}</span>
                    ) : null}
                  </span>
                </span>
                <span className="flex items-end justify-between gap-3" aria-hidden>
                  <span className="text-xs text-muted-foreground sm:text-sm">
                    {s.descricao ??
                      (s.subsegmentos.length > 0 ? "Toque para ver as opções" : "Em breve")}
                  </span>
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-foreground/10 transition-colors group-hover:bg-[var(--tone)] group-hover:text-background">
                    <ChevronRight className="size-5" />
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {segmento && visual ? (
        <section
          ref={subRef}
          aria-labelledby="titulo-subsegmentos"
          className="scroll-mt-24"
          style={{ "--tone": visual.tone } as React.CSSProperties}
        >
          <h3 id="titulo-subsegmentos" className="mb-1 text-xl font-bold">
            {segmento.subsegmentos.length > 0
              ? `Qual serviço de ${segmento.nome.toLowerCase()}?`
              : segmento.nome}
          </h3>
          {segmento.subsegmentos.length === 0 ? (
            <p className="text-muted-foreground">Ainda não há opções disponíveis aqui.</p>
          ) : (
            <>
              <p className="mb-4 text-sm text-muted-foreground">
                Escolha o que mais se parece com o que você precisa.
              </p>
              <ul className="grid gap-2 sm:grid-cols-2">
                {segmento.subsegmentos.map((sub) => (
                  <li key={sub.slug}>
                    <Link
                      href={`/orcamento?segmento=${encodeURIComponent(segmento.slug)}&subsegmento=${encodeURIComponent(sub.slug)}`}
                      className="group flex min-h-16 items-center gap-3 rounded-xl border bg-card px-4 py-3 transition-colors hover:border-[var(--tone)]"
                    >
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="text-base font-semibold">{sub.nome}</span>
                        {sub.descricao ? (
                          <span className="text-sm text-muted-foreground">{sub.descricao}</span>
                        ) : null}
                      </span>
                      <ArrowRight
                        className="size-5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--tone)]"
                        aria-hidden
                      />
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
      ) : null}
    </div>
  );
}
