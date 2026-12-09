"use client";

import { useEffect } from "react";

/** Registra o service worker (notificações e app instalado). */
export function RegisterServiceWorker() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // Sem service worker o site continua funcionando; só não há notificações.
    });
  }, []);
  return null;
}
