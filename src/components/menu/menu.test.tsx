// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

let pathname = "/donos";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

import { AppMenu } from "./app-menu";
import { findActiveHref, getMenuItems, MENU_BY_ROLE } from "./config";

describe("configuração do menu", () => {
  it("tem itens por perfil, com rótulo e rota", () => {
    for (const role of ["dono", "prestador", "cliente"] as const) {
      const items = getMenuItems(role);
      expect(items.length).toBeGreaterThan(0);
      for (const item of items) {
        expect(item.label).toBeTruthy();
        expect(item.href.startsWith("/")).toBe(true);
      }
    }
    expect(getMenuItems("dono").map((i) => i.label)).toEqual([
      "Início",
      "Pedidos",
      "Prestadores",
      "Segmentos",
      "Comentários",
      "Minha conta",
    ]);
  });

  it("perfil desconhecido não tem itens", () => {
    expect(getMenuItems("hacker")).toEqual([]);
    expect(getMenuItems("__proto__")).toEqual([]);
  });

  it("item ativo é o mais específico", () => {
    const items = MENU_BY_ROLE.dono;
    expect(findActiveHref(items, "/donos")).toBe("/donos");
    expect(findActiveHref(items, "/donos/pedidos/123")).toBe("/donos/pedidos");
    expect(findActiveHref(items, "/outra")).toBeNull();
  });
});

describe("AppMenu", () => {
  it("mostra os itens e marca a tela atual com aria-current", () => {
    pathname = "/donos/segmentos";
    render(<AppMenu items={getMenuItems("dono")} title="Teste" />);
    const nav = screen.getByRole("navigation", { name: "Menu principal" });
    expect(nav).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Segmentos" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Início" })).not.toHaveAttribute("aria-current");
  });

  it("botão abre e fecha; Esc fecha; escolher um item fecha", () => {
    pathname = "/donos";
    render(<AppMenu items={getMenuItems("dono")} title="Teste" />);
    const button = screen.getByRole("button", { name: "Menu" });
    expect(button).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(button);
    expect(screen.getByRole("button", { name: "Fechar" })).toHaveAttribute("aria-expanded", "true");

    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.getByRole("button", { name: "Menu" })).toHaveAttribute("aria-expanded", "false");

    fireEvent.click(screen.getByRole("button", { name: "Menu" }));
    fireEvent.click(screen.getByRole("link", { name: "Pedidos" }));
    expect(screen.getByRole("button", { name: "Menu" })).toHaveAttribute("aria-expanded", "false");
  });

  it("o mesmo componente serve para outro perfil", () => {
    pathname = "/prestador/fila";
    render(<AppMenu items={getMenuItems("prestador")} title="Teste" />);
    expect(screen.getByRole("link", { name: "Pedidos abertos" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.queryByRole("link", { name: "Segmentos" })).toBeNull();
  });
});
