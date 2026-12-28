import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";

/** Topo das páginas públicas (início e pedido de orçamento). */
export function SiteHeader({ children }: { children?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-40 border-b bg-background/85 backdrop-blur">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-2 px-3 sm:px-4">
        <Logo href="/" size="sm" priority />
        <div className="flex items-center gap-1">
          <ThemeToggle />
          {children}
        </div>
      </div>
    </header>
  );
}
