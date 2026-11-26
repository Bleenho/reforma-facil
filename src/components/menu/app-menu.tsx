"use client";

import {
  Bell,
  ClipboardList,
  House,
  Inbox,
  Layers,
  Menu as MenuIconSvg,
  MessageSquare,
  PlusCircle,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useId, useState } from "react";
import { cn } from "@/lib/utils";
import { findActiveHref, type MenuIcon, type MenuItem } from "./config";

const ICONS: Record<MenuIcon, LucideIcon> = {
  inicio: House,
  pedidos: ClipboardList,
  prestadores: Users,
  segmentos: Layers,
  comentarios: MessageSquare,
  conta: UserRound,
  fila: Inbox,
  novo: PlusCircle,
  avisos: Bell,
};

/**
 * Menu único dos três perfis. No computador fica fixo na lateral; no celular
 * abre e fecha pelo botão "Menu" (Esc fecha, escolher um item fecha).
 */
export function AppMenu({
  items,
  title,
  footer,
}: {
  items: readonly MenuItem[];
  title: string;
  footer?: React.ReactNode;
}) {
  const pathname = usePathname();
  const activeHref = findActiveHref(items, pathname);
  const [open, setOpen] = useState(false);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="md:sticky md:top-0 md:h-dvh md:w-64 md:shrink-0 md:border-r md:bg-muted/30">
      <div className="flex items-center justify-between border-b px-4 py-3 md:border-b-0 md:py-5">
        <Link href={items[0]?.href ?? "/"} className="text-lg font-bold">
          {title}
        </Link>
        <button
          type="button"
          className="inline-flex h-11 items-center gap-2 rounded-md border px-3 text-sm font-medium md:hidden"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? (
            <X className="size-5" aria-hidden />
          ) : (
            <MenuIconSvg className="size-5" aria-hidden />
          )}
          {open ? "Fechar" : "Menu"}
        </button>
      </div>
      <div
        id={panelId}
        className={cn("border-b px-2 pb-3 md:block md:border-b-0", open ? "block" : "hidden")}
      >
        <nav aria-label="Menu principal">
          <ul className="grid gap-1">
            {items.map((item) => {
              const Icon = item.icon ? ICONS[item.icon] : null;
              const active = item.href === activeHref;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setOpen(false)}
                    className={cn(
                      "flex min-h-11 items-center gap-3 rounded-md px-3 text-base hover:bg-accent",
                      active && "bg-primary text-primary-foreground hover:bg-primary/90",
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
        {footer ? <div className="mt-4 px-1">{footer}</div> : null}
      </div>
    </div>
  );
}
