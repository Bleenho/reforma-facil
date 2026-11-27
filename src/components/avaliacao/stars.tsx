import { Star } from "lucide-react";
import { cn } from "@/lib/utils";

/** Nota em estrelas (só exibição). */
export function Stars({ value, className }: { value: number; className?: string }) {
  const rounded = Math.round(value);
  return (
    <span
      className={cn("inline-flex items-center gap-0.5", className)}
      role="img"
      aria-label={`${value.toLocaleString("pt-BR")} de 5 estrelas`}
    >
      {[1, 2, 3, 4, 5].map((n) => (
        <Star
          key={n}
          aria-hidden
          className={cn(
            "size-4",
            n <= rounded ? "fill-amber-400 text-amber-400" : "text-muted-foreground/50",
          )}
        />
      ))}
    </span>
  );
}
