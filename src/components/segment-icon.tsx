import { cn } from "@/lib/utils";
import { segmentVisual } from "./segment-visual";

/** Ícone do serviço num quadrado com a cor dele. */
export function SegmentIcon({
  slug,
  size = "md",
  className,
}: {
  slug: string | null | undefined;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const { icon: Icon, tone } = segmentVisual(slug);
  return (
    <span
      style={{ "--tone": tone } as React.CSSProperties}
      className={cn(
        "flex shrink-0 items-center justify-center rounded-xl bg-[color-mix(in_oklab,var(--tone)_14%,transparent)] text-[var(--tone)] ring-1 ring-[color-mix(in_oklab,var(--tone)_35%,transparent)]",
        size === "sm" ? "size-9" : size === "lg" ? "size-14 rounded-2xl" : "size-11",
        className,
      )}
      aria-hidden
    >
      <Icon className={size === "lg" ? "size-7" : size === "sm" ? "size-4.5" : "size-5.5"} />
    </span>
  );
}
