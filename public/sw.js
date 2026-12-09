/*
 * Service worker do De Forma Rápida: mostra as notificações e abre o app no
 * lugar certo ao tocar. Não guarda páginas em cache, para nunca mostrar dado velho.
 */

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

// Só endereços do próprio app ("/prestador/pedidos/1"), nunca de outro site.
// Confere a origem já montada: "//x.com" e "/\x.com" viram outro site no navegador.
function safePath(url) {
  if (typeof url !== "string" || !url.startsWith("/")) return "/app";
  try {
    const full = new URL(url, self.location.origin);
    if (full.origin !== self.location.origin) return "/app";
    return full.pathname + full.search + full.hash;
  } catch {
    return "/app";
  }
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  const title = typeof data.title === "string" && data.title ? data.title : "De Forma Rápida";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: typeof data.body === "string" ? data.body : "",
      icon: "/marca/icon-192.png",
      badge: "/marca/badge-96.png",
      tag: typeof data.tag === "string" ? data.tag : undefined,
      renotify: Boolean(data.tag),
      data: { url: safePath(data.url) },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(
    safePath(event.notification.data && event.notification.data.url),
    self.location.origin,
  );
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        if (new URL(client.url).origin === url.origin && "focus" in client) {
          await client.focus();
          if ("navigate" in client) await client.navigate(url.href);
          return;
        }
      }
      await self.clients.openWindow(url.href);
    })(),
  );
});
