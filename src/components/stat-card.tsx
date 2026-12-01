import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

/** Número de destaque com ícone (painéis). Com href, vira link. */
export function StatCard({
  icon: Icon,
  value,
  label,
  href,
  tone = "var(--brand)",
  className,
  testId,
}: {
  icon: LucideIcon;
  value: React.ReactNode;
  label: string;
  href?: string;
  tone?: string;
  className?: string;
  testId?: string;
}) {
  const body = (
    <>
      <span
        className="flex size-10 items-center justify-center rounded-xl bg-[color-mix(in_oklab,var(--tone)_14%,transparent)] text-[var(--tone)]"
        aria-hidden
      >
        <Icon className="size-5" />
      </span>
      <span className="mt-3 block font-display text-3xl font-extrabold">{value}</span>
      <span className="block text-sm text-muted-foreground">{label}</span>
    </>
  );
  const cls = cn(
    "panel block transition-colors",
    href && "hover:border-[color-mix(in_oklab,var(--tone)_50%,transparent)] hover:bg-accent",
    className,
  );
  const style = { "--tone": tone } as React.CSSProperties;
  return href ? (
    <Link href={href} className={cls} style={style} data-testid={testId}>
      {body}
    </Link>
  ) : (
    <div className={cls} style={style} data-testid={testId}>
      {body}
    </div>
  );
}
