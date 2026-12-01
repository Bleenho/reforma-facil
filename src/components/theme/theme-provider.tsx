"use client";

import { ThemeProvider as NextThemesProvider } from "next-themes";

/** Tema escuro por padrão (cara da marca); o usuário pode trocar para claro. */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  return (
    <NextThemesProvider
      attribute="class"
      defaultTheme="dark"
      enableSystem={false}
      disableTransitionOnChange
      storageKey="rrb-tema"
    >
      {children}
    </NextThemesProvider>
  );
}
