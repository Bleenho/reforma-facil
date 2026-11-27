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
    { label: "Minha conta", href: "/donos/conta", icon: "conta" },
  ],
  prestador: [
    { label: "Início", href: "/prestador", icon: "inicio" },
    { label: "Pedidos abertos", href: "/prestador/fila", icon: "fila" },
    { label: "Meus pedidos", href: "/prestador/meus-pedidos", icon: "pedidos" },
    { label: "Avaliações", href: "/prestador/avaliacoes", icon: "comentarios" },
    { label: "Avisos", href: "/prestador/avisos", icon: "avisos" },
    { label: "Minha conta", href: "/prestador/conta", icon: "conta" },
  ],
  cliente: [
    { label: "Meus pedidos", href: "/cliente", icon: "pedidos" },
    { label: "Novo pedido", href: "/", icon: "novo" },
    { label: "Avisos", href: "/cliente/avisos", icon: "avisos" },
    { label: "Minha conta", href: "/cliente/conta", icon: "conta" },
  ],
};

/** Atalhos da barra inferior do celular (os 4 destinos mais usados de cada perfil). */
export const BOTTOM_BY_ROLE: Record<MenuRole, readonly MenuItem[]> = {
  dono: [
    { label: "Início", href: "/donos", icon: "inicio" },
    { label: "Pedidos", href: "/donos/pedidos", icon: "pedidos" },
    { label: "Prestadores", href: "/donos/prestadores", icon: "prestadores" },
    { label: "Conta", href: "/donos/conta", icon: "conta" },
  ],
  prestador: [
    { label: "Início", href: "/prestador", icon: "inicio" },
    { label: "Abertos", href: "/prestador/fila", icon: "fila" },
    { label: "Meus pedidos", href: "/prestador/meus-pedidos", icon: "pedidos" },
    { label: "Conta", href: "/prestador/conta", icon: "conta" },
  ],
  cliente: [
    { label: "Início", href: "/", icon: "inicio" },
    { label: "Meus pedidos", href: "/cliente", icon: "pedidos" },
    { label: "Suporte", href: "#suporte", icon: "suporte", external: true },
    { label: "Conta", href: "/cliente/conta", icon: "conta" },
  ],
};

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
  if (!Object.hasOwn(BOTTOM_BY_ROLE, role)) return [];
  return BOTTOM_BY_ROLE[role as MenuRole].flatMap((item) =>
    item.icon === "suporte" ? (suporteUrl ? [{ ...item, href: suporteUrl }] : []) : [item],
  );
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
