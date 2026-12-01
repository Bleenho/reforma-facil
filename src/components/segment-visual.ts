import { CarFront, House, Sparkles, Trees, Truck, Wrench, type LucideIcon } from "lucide-react";

export type SegmentVisual = {
  icon: LucideIcon;
  /** Cor do serviço (variável CSS), usada em --tone. */
  tone: string;
  /** "Rápida"/"Rápido", decorativo, como na identidade visual. */
  tagline: string | null;
  /** Logo própria do serviço (em public/), no lugar do ícone. */
  logo?: string;
};

const VISUALS: { match: RegExp; visual: SegmentVisual }[] = [
  {
    match: /reforma|obra|constru/,
    visual: {
      icon: House,
      tone: "var(--seg-reforma)",
      tagline: "Rápida",
      logo: "/marca/segmentos/reforma.png",
    },
  },
  {
    match: /limpeza|faxina/,
    visual: { icon: Sparkles, tone: "var(--seg-limpeza)", tagline: "Rápida" },
  },
  {
    match: /frete|mudanc|carreto/,
    visual: { icon: Truck, tone: "var(--seg-frete)", tagline: "Rápido" },
  },
  {
    match: /guincho|reboque/,
    visual: { icon: CarFront, tone: "var(--seg-guincho)", tagline: "Rápido" },
  },
  { match: /jardi|poda/, visual: { icon: Trees, tone: "var(--seg-limpeza)", tagline: null } },
];

const PADRAO: SegmentVisual = { icon: Wrench, tone: "var(--seg-padrao)", tagline: null };

/** Ícone e cor de um segmento pelo slug; segmento novo dos donos cai no visual padrão. */
export function segmentVisual(slug: string | null | undefined): SegmentVisual {
  const s = (slug ?? "").toLowerCase();
  return VISUALS.find((v) => v.match.test(s))?.visual ?? PADRAO;
}

/** Estilo para usar a cor do serviço com as classes card-tone / text-[var(--tone)]. */
export function toneStyle(slug: string | null | undefined): React.CSSProperties {
  return { "--tone": segmentVisual(slug).tone } as React.CSSProperties;
}

/** O "Rápida" decorativo só aparece se o nome do segmento ainda não tiver a palavra. */
export function taglineFor(nome: string, visual: SegmentVisual): string | null {
  if (!visual.tagline) return null;
  return /r[áa]pid/i.test(nome) ? null : visual.tagline;
}
