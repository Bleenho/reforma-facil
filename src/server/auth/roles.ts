import type { Papel } from "@/generated/prisma/enums";

export type { Papel };

/** Tela inicial de cada perfil depois do login. */
export const HOME_BY_ROLE: Record<Papel, string> = {
  dono: "/donos",
  prestador: "/prestador",
  cliente: "/cliente",
};

/** Onde cada perfil faz login. Donos e prestadores: e-mail e senha em /entrar. Clientes: Google, link ou senha em /cliente/entrar. */
export const LOGIN_BY_ROLE: Record<Papel, string> = {
  dono: "/entrar",
  prestador: "/entrar",
  cliente: "/cliente/entrar",
};

/** Quem pode ter senha: todos os perfis. Cliente com senha continua só na área do cliente. */
export function isPasswordRole(role: Papel): boolean {
  return role === "dono" || role === "prestador" || role === "cliente";
}
