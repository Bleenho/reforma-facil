import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

export const SLOGAN = "A solução está a um clique";

/** Só o símbolo da marca, nas versões dos dois temas. */
export function LogoMark({ className, priority }: { className?: string; priority?: boolean }) {
  return (
    <span className={cn("relative inline-block aspect-[256/203] h-9 shrink-0", className)}>
      <Image
        src="/marca/logo.png"
        alt=""
        fill
        sizes="160px"
        priority={priority}
        className="hidden object-contain dark:block"
      />
      <Image
        src="/marca/logo-claro.png"
        alt=""
        fill
        sizes="160px"
        priority={priority}
        className="object-contain dark:hidden"
      />
    </span>
  );
}

/** Nome da marca com "Rápida" em ciano, como na identidade visual. */
export function BrandName({ className }: { className?: string }) {
  return (
    <span className={cn("font-display font-extrabold tracking-tight whitespace-nowrap", className)}>
      De Forma <span className="text-brand italic">Rápida</span>
    </span>
  );
}

/** Logo completa (símbolo + nome + slogan opcional). Com href, vira link. */
export function Logo({
  href,
  slogan = false,
  size = "md",
  className,
  priority,
}: {
  href?: string;
  slogan?: boolean;
  size?: "sm" | "md" | "lg";
  className?: string;
  priority?: boolean;
}) {
  const content = (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark
        priority={priority}
        className={size === "lg" ? "h-16" : size === "sm" ? "h-7" : "h-9"}
      />
      <span className="flex flex-col leading-tight">
        <BrandName
          className={
            size === "lg" ? "text-2xl" : size === "sm" ? "text-sm min-[400px]:text-base" : "text-lg"
          }
        />
        {slogan ? <span className="text-xs text-muted-foreground italic">{SLOGAN}</span> : null}
      </span>
    </span>
  );
  return href ? (
    <Link href={href} aria-label="De Forma Rápida, início" className="rounded-md">
      {content}
    </Link>
  ) : (
    content
  );
}
