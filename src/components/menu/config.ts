/** Ícones disponíveis no menu (nomes, para poder vir do servidor). */
export type MenuIcon =
  | "inicio"
  | "pedidos"
  | "prestadores"
  | "segmentos"
  | "comentarios"
  | "conta"
  | "fila"
  | "novo"
  | "avisos"
  | "suporte";

export type MenuItem = {
  label: string;
  href: string;
  icon?: MenuIcon;
  /** Rótulo curto para a barra inferior do celular (sem ele, usa o label). */
  short?: string;
  /** Link para fora do app (ex.: WhatsApp do suporte): abre em nova aba. */
  external?: boolean;
};

export type MenuRole = "dono" | "prestador" | "cliente";

/** Itens do menu de cada perfil. Um único componente de menu usa esta configuração. */
export const MENU_BY_ROLE: Record<MenuRole, readonly MenuItem[]> = {
  dono: [
    { label: "Início", href: "/donos", icon: "inicio" },
    { label: "Pedidos", href: "/donos/pedidos", icon: "pedidos" },
    { label: "Prestadores", href: "/donos/prestadores", icon: "prestadores" },
    { label: "Segmentos", href: "/donos/segmentos", icon: "segmentos" },
    { label: "Comentários", href: "/donos/comentarios", icon: "comentarios" },
    { label: "Minha conta", short: "Conta", href: "/donos/conta", icon: "conta" },
  ],
  prestador: [
    { label: "Início", href: "/prestador", icon: "inicio" },
    { label: "Pedidos abertos", short: "Abertos", href: "/prestador/fila", icon: "fila" },
    { label: "Meus pedidos", href: "/prestador/meus-pedidos", icon: "pedidos" },
    { label: "Avaliações", href: "/prestador/avaliacoes", icon: "comentarios" },
    { label: "Avisos", href: "/prestador/avisos", icon: "avisos" },
    { label: "Minha conta", short: "Conta", href: "/prestador/conta", icon: "conta" },
  ],
  cliente: [
    { label: "Meus pedidos", href: "/cliente", icon: "pedidos" },
    { label: "Novo pedido", href: "/", icon: "novo" },
    { label: "Avisos", href: "/cliente/avisos", icon: "avisos" },
    { label: "Minha conta", short: "Conta", href: "/cliente/conta", icon: "conta" },
  ],
};

/**
 * Atalhos da barra inferior do celular: quais itens do MENU_BY_ROLE entram
 * (pelo href, na ordem), sem repetir a configuração. "suporte" é o WhatsApp
 * da empresa, que só existe quando SUPORTE_WHATSAPP está configurada.
 */
export const BOTTOM_HREFS: Record<MenuRole, readonly string[]> = {
  dono: ["/donos", "/donos/pedidos", "/donos/prestadores", "/donos/conta"],
  prestador: ["/prestador", "/prestador/fila", "/prestador/meus-pedidos", "/prestador/conta"],
  cliente: ["/", "/cliente", "suporte", "/cliente/conta"],
};

const SUPORTE_ITEM: MenuItem = { label: "Suporte", href: "", icon: "suporte", external: true };

/** Onde fica a lista de avisos de cada perfil (sino do topo); donos não têm. */
export const AVISOS_HREF: Record<MenuRole, string | null> = {
  dono: null,
  prestador: "/prestador/avisos",
  cliente: "/cliente/avisos",
};

/**
 * Atalhos da barra inferior. O item Suporte usa o link do WhatsApp e some
 * quando ele não está configurado.
 */
export function getBottomItems(role: string, suporteUrl: string | null): readonly MenuItem[] {
  if (!Object.hasOwn(BOTTOM_HREFS, role)) return [];
  const menu = MENU_BY_ROLE[role as MenuRole];
  return BOTTOM_HREFS[role as MenuRole].flatMap((href): MenuItem[] => {
    if (href === "suporte") return suporteUrl ? [{ ...SUPORTE_ITEM, href: suporteUrl }] : [];
    const item = menu.find((i) => i.href === href);
    return item ? [{ ...item, label: item.short ?? item.label }] : [];
  });
}

/** Itens do menu para o perfil; lista vazia para perfil desconhecido. */
export function getMenuItems(role: string): readonly MenuItem[] {
  return Object.hasOwn(MENU_BY_ROLE, role) ? MENU_BY_ROLE[role as MenuRole] : [];
}

/** Item ativo: o de href mais longo que bate com a rota atual. */
export function findActiveHref(items: readonly MenuItem[], pathname: string): string | null {
  let best: string | null = null;
  for (const { href } of items) {
    const matches = pathname === href || (href !== "/" && pathname.startsWith(`${href}/`));
    if (matches && (!best || href.length > best.length)) best = href;
  }
  return best;
}
