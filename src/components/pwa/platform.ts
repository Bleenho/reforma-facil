export type Plataforma = "ios" | "android" | "desktop";

/**
 * De que tipo é o aparelho, para dar a instrução certa de instalar.
 * iPad recente se apresenta como "Macintosh", mas tem tela de toque.
 */
export function detectPlatform(userAgent: string, maxTouchPoints = 0): Plataforma {
  if (/iPhone|iPad|iPod/i.test(userAgent)) return "ios";
  if (/Macintosh/i.test(userAgent) && maxTouchPoints > 1) return "ios";
  if (/Android/i.test(userAgent)) return "android";
  return "desktop";
}

/** Resumo curto para a pessoa reconhecer o aparelho (ex.: "Android · Chrome"). */
export function resumoAparelho(userAgent: string, maxTouchPoints = 0): string {
  const sistema =
    detectPlatform(userAgent, maxTouchPoints) === "ios"
      ? "iPhone/iPad"
      : /Android/i.test(userAgent)
        ? "Android"
        : /Windows/i.test(userAgent)
          ? "Windows"
          : /Mac OS X|Macintosh/i.test(userAgent)
            ? "Mac"
            : /Linux/i.test(userAgent)
              ? "Linux"
              : "Computador";
  const navegador = /SamsungBrowser/i.test(userAgent)
    ? "Samsung Internet"
    : /Edg\//i.test(userAgent)
      ? "Edge"
      : /Firefox|FxiOS/i.test(userAgent)
        ? "Firefox"
        : /Chrome|CriOS/i.test(userAgent)
          ? "Chrome"
          : /Safari/i.test(userAgent)
            ? "Safari"
            : "Navegador";
  return `${sistema} · ${navegador}`;
}

/** Chave pública VAPID (base64url) no formato que o pushManager.subscribe() pede. */
export function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const padded = value + "=".repeat((4 - (value.length % 4)) % 4);
  const raw = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}
