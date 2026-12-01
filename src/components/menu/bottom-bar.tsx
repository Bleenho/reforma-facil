"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { findActiveHref, type MenuItem } from "./config";
import { MENU_ICONS } from "./icons";

/** Barra de atalhos fixa no rodapé do celular (some no computador). */
export function BottomBar({ items }: { items: readonly MenuItem[] }) {
  const pathname = usePathname();
  const activeHref = findActiveHref(
    items.filter((i) => !i.external),
    pathname,
  );
  if (items.length === 0) return null;
  return (
    <nav
      aria-label="Atalhos"
      className="fixed inset-x-0 bottom-0 z-30 border-t bg-background/90 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
    >
      <ul
        className="mx-auto grid max-w-md"
        style={{ gridTemplateColumns: `repeat(${items.length}, 1fr)` }}
      >
        {items.map((item) => {
          const Icon = item.icon ? MENU_ICONS[item.icon] : null;
          const active = !item.external && item.href === activeHref;
          const className = cn(
            "flex min-h-16 flex-col items-center justify-center gap-1 px-1 text-xs font-medium text-muted-foreground",
            active && "text-brand",
          );
          const content = (
            <>
              {Icon ? (
                <Icon
                  className={cn("size-6", active && "drop-shadow-[0_0_8px_var(--brand)]")}
                  aria-hidden
                />
              ) : null}
              <span className="truncate">{item.label}</span>
            </>
          );
          return (
            <li key={item.label}>
              {item.external ? (
                <a href={item.href} target="_blank" rel="noopener noreferrer" className={className}>
                  {content}
                </a>
              ) : (
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={className}
                >
                  {content}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
