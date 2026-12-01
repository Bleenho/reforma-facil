// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

let pathname = "/donos";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

import { AppMenu } from "./app-menu";
import { BottomBar } from "./bottom-bar";
import { findActiveHref, getBottomItems, getMenuItems, MENU_BY_ROLE } from "./config";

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

describe("barra inferior do celular", () => {
  it("tem no máximo 4 atalhos por perfil e só rotas internas, fora o Suporte", () => {
    for (const role of ["dono", "prestador", "cliente"] as const) {
      const items = getBottomItems(role, "https://wa.me/5511999999999");
      expect(items.length).toBeGreaterThan(0);
      expect(items.length).toBeLessThanOrEqual(4);
      for (const item of items) {
        if (item.external) expect(item.href.startsWith("https://wa.me/")).toBe(true);
        else expect(item.href.startsWith("/")).toBe(true);
      }
    }
  });

  it("usa os mesmos itens do menu principal (sem repetir configuração)", () => {
    for (const role of ["dono", "prestador", "cliente"] as const) {
      const menuHrefs = getMenuItems(role).map((i) => i.href);
      for (const item of getBottomItems(role, null)) expect(menuHrefs).toContain(item.href);
    }
  });

  it("Suporte só aparece quando o WhatsApp está configurado", () => {
    expect(getBottomItems("cliente", null).map((i) => i.label)).toEqual([
      "Novo pedido",
      "Meus pedidos",
      "Conta",
    ]);
    const comSuporte = getBottomItems("cliente", "https://wa.me/5511999999999?text=oi");
    expect(comSuporte.find((i) => i.label === "Suporte")?.href).toBe(
      "https://wa.me/5511999999999?text=oi",
    );
    expect(getBottomItems("hacker", "https://wa.me/1")).toEqual([]);
  });

  it("marca o atalho da tela atual e abre o Suporte em nova aba", () => {
    pathname = "/cliente";
    render(<BottomBar items={getBottomItems("cliente", "https://wa.me/5511999999999")} />);
    const nav = screen.getByRole("navigation", { name: "Atalhos" });
    expect(nav).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Meus pedidos" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    expect(screen.getByRole("link", { name: "Novo pedido" })).not.toHaveAttribute("aria-current");
    const suporte = screen.getByRole("link", { name: "Suporte" });
    expect(suporte).toHaveAttribute("target", "_blank");
    expect(suporte).toHaveAttribute("rel", expect.stringContaining("noopener"));
  });
});
