import { readFileSync } from "node:fs";
import path from "node:path";
import { runInNewContext } from "node:vm";
import { beforeEach, describe, expect, it, vi } from "vitest";

/** Roda o public/sw.js num "self" falso e devolve os eventos que ele registrou. */
function carregarSw(clients: { url: string }[] = []) {
  const handlers: Record<string, (event: unknown) => void> = {};
  const showNotification = vi.fn(async () => {});
  const janelas = clients.map((c) => ({
    url: c.url,
    focus: vi.fn(async () => {}),
    navigate: vi.fn(async () => {}),
  }));
  const openWindow = vi.fn(async () => {});
  const self = {
    location: { origin: "https://app.exemplo.com" },
    registration: { showNotification },
    clients: { matchAll: async () => janelas, openWindow, claim: async () => {} },
    skipWaiting: () => {},
    addEventListener: (nome: string, fn: (event: unknown) => void) => (handlers[nome] = fn),
  };
  const codigo = readFileSync(path.join(process.cwd(), "public", "sw.js"), "utf8");
  runInNewContext(codigo, { self, URL });
  return { handlers, showNotification, janelas, openWindow };
}

async function disparar(fn: (event: unknown) => void, base: object) {
  let espera: Promise<unknown> = Promise.resolve();
  fn({ ...base, waitUntil: (p: Promise<unknown>) => (espera = p) });
  await espera;
}

describe("service worker", () => {
  let sw: ReturnType<typeof carregarSw>;
  beforeEach(() => {
    sw = carregarSw();
  });

  it("mostra a notificação com título, texto, ícone e o link do aviso", async () => {
    const payload = {
      title: "Pedido novo",
      body: "Pintura em Moema",
      url: "/prestador/fila",
      tag: "pedido-1",
    };
    await disparar(sw.handlers.push!, { data: { json: () => payload } });
    expect(sw.showNotification).toHaveBeenCalledWith("Pedido novo", {
      body: "Pintura em Moema",
      icon: "/marca/icon-192.png",
      badge: "/marca/badge-96.png",
      tag: "pedido-1",
      renotify: true,
      data: { url: "/prestador/fila" },
    });
  });

  it.each([
    ["https://outro.com/x"],
    ["//outro.com/x"],
    ["/\\outro.com/x"],
    ["javascript:alert(1)"],
    [42],
  ])("link que não é do app (%s) vira /app", async (url) => {
    await disparar(sw.handlers.push!, { data: { json: () => ({ title: "t", body: "b", url }) } });
    const opcoes = (sw.showNotification.mock.calls[0] as unknown[])[1] as { data: { url: string } };
    expect(opcoes.data.url).toBe("/app");
  });

  it("sem conteúdo legível ainda mostra uma notificação do app", async () => {
    await disparar(sw.handlers.push!, {
      data: {
        json: () => {
          throw new Error("não é JSON");
        },
        text: () => "oi",
      },
    });
    expect(sw.showNotification).toHaveBeenCalledWith(
      "De Forma Rápida",
      expect.objectContaining({ body: "oi", data: { url: "/app" } }),
    );
  });

  it("ao tocar, abre o app no link (e nunca em outro site)", async () => {
    const close = vi.fn();
    await disparar(sw.handlers.notificationclick!, {
      notification: { close, data: { url: "/\\outro.com" } },
    });
    expect(close).toHaveBeenCalled();
    expect(sw.openWindow).toHaveBeenCalledWith("https://app.exemplo.com/app");
  });

  it("ao tocar com o app já aberto, foca a janela e vai para o link", async () => {
    sw = carregarSw([{ url: "https://app.exemplo.com/prestador" }]);
    await disparar(sw.handlers.notificationclick!, {
      notification: { close: () => {}, data: { url: "/prestador/pedidos/7" } },
    });
    expect(sw.janelas[0]!.focus).toHaveBeenCalled();
    expect(sw.janelas[0]!.navigate).toHaveBeenCalledWith(
      "https://app.exemplo.com/prestador/pedidos/7",
    );
    expect(sw.openWindow).not.toHaveBeenCalled();
  });
});
