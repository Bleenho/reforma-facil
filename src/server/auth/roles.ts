import type { Papel } from "@/generated/prisma/enums";

export type { Papel };

/** Tela inicial de cada perfil depois do login. */
export const HOME_BY_ROLE: Record<Papel, string> = {
  dono: "/donos",
  prestador: "/prestador",
  cliente: "/cliente",
};

/** Onde cada perfil faz login. Donos e prestadores: e-mail e senha. Clientes: Google ou link. */
export const LOGIN_BY_ROLE: Record<Papel, string> = {
  dono: "/entrar",
  prestador: "/entrar",
  cliente: "/cliente/entrar",
};

export function isPasswordRole(role: Papel): boolean {
  return role === "dono" || role === "prestador";
}
