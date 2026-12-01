"use client";

import { Bell, Menu as MenuIconSvg, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { BrandName, LogoMark } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { cn } from "@/lib/utils";
import { findActiveHref, type MenuItem } from "./config";
import { MENU_ICONS } from "./icons";

/**
 * Menu único dos três perfis. No computador fica fixo na lateral; no celular
 * fica no topo (logo, sino, tema e botão "Menu", que abre o menu completo;
 * Esc fecha, escolher um item fecha).
 */
export function AppMenu({
  items,
  title,
  footer,
  avisos,
}: {
  items: readonly MenuItem[];
  /** Nome da área (ex.: "Área do prestador"). */
  title: string;
  footer?: React.ReactNode;
  /** Sino de avisos no topo (link e quantidade não lida). */
  avisos?: { href: string; unread: number } | null;
}) {
  const pathname = usePathname();
  const activeHref = findActiveHref(items, pathname);
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const home = items[0]?.href ?? "/";

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  const bell = avisos ? (
    <Link
      href={avisos.href}
      aria-label={avisos.unread > 0 ? `Avisos: ${avisos.unread} novo(s)` : "Avisos"}
      className="relative inline-flex size-11 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
    >
      <Bell className="size-5" aria-hidden />
      {avisos.unread > 0 ? (
        <span className="absolute top-2 right-2 size-2.5 rounded-full bg-brand ring-2 ring-background" />
      ) : null}
    </Link>
  ) : null;

  return (
    <div className="sticky top-0 z-40 md:h-dvh md:w-72 md:shrink-0 md:border-r md:border-sidebar-border md:bg-sidebar">
      <div className="flex h-16 items-center justify-between gap-2 border-b bg-background/85 px-3 backdrop-blur md:h-auto md:flex-col md:items-stretch md:gap-1 md:border-b-0 md:bg-transparent md:px-5 md:pt-6 md:pb-4 md:backdrop-blur-none">
        <Link href={home} className="flex min-w-0 items-center gap-2.5 rounded-md">
          <LogoMark className="h-7 md:h-10" priority />
          <span className="flex min-w-0 flex-col leading-tight">
            <BrandName className="truncate text-[15px] md:text-base" />
            <span className="truncate text-xs text-muted-foreground">{title}</span>
          </span>
        </Link>
        <div className="flex shrink-0 items-center md:hidden">
          {bell}
          <button
            type="button"
            className="ml-0.5 inline-flex size-11 items-center justify-center rounded-full border bg-card"
            aria-expanded={open}
            aria-controls={panelId}
            onClick={() => setOpen((value) => !value)}
          >
            {open ? (
              <X className="size-5" aria-hidden />
            ) : (
              <MenuIconSvg className="size-5" aria-hidden />
            )}
            <span className="sr-only">{open ? "Fechar" : "Menu"}</span>
          </button>
        </div>
      </div>

      {open ? (
        <div
          className="fixed inset-x-0 top-16 bottom-0 z-40 bg-black/50 md:hidden"
          aria-hidden
          onClick={() => setOpen(false)}
        />
      ) : null}

      <div
        id={panelId}
        className={cn(
          "fixed inset-x-0 top-16 z-50 max-h-[calc(100dvh-4rem)] overflow-y-auto rounded-b-2xl border-b bg-sidebar px-3 pt-3 pb-5 shadow-2xl",
          "md:static md:block md:max-h-none md:rounded-none md:border-b-0 md:bg-transparent md:px-3 md:pt-2 md:shadow-none",
          open ? "block" : "hidden",
        )}
      >
        <nav aria-label="Menu principal">
          <ul className="grid gap-1">
            {items.map((item) => {
              const Icon = item.icon ? MENU_ICONS[item.icon] : null;
              const active = item.href === activeHref;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setOpen(false)}
                    className={cn(
                      "flex min-h-12 items-center gap-3 rounded-xl px-3 text-base font-medium text-muted-foreground transition-colors hover:bg-sidebar-accent hover:text-foreground",
                      active &&
                        "bg-primary/12 text-foreground ring-1 ring-primary/40 hover:bg-primary/15 [&>svg]:text-brand",
                    )}
                  >
                    {Icon ? <Icon className="size-5" aria-hidden /> : null}
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
        <div className="mt-4 grid gap-2 border-t pt-4 md:mt-6">
          <div className="flex items-center gap-2">
            <span className="hidden md:inline-flex">{bell}</span>
            <ThemeToggle withLabel className="flex-1" />
          </div>
          {footer}
        </div>
      </div>
    </div>
  );
}
