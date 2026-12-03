/**
 * Para onde o login OAuth do MCP pode devolver o código. Qualquer um consegue
 * registrar um cliente (registro dinâmico), então o destino fica restrito aos
 * aplicativos do Claude, ao endereço exato de retorno dos conectores do ChatGPT
 * e ao próprio computador (Claude Code e testes locais).
 * Assim um site qualquer não recebe um token de dono, nem usa o site como redirecionador.
 */
const CLAUDE_HOSTS = new Set(["claude.ai", "claude.com"]);
/** ChatGPT (conectores MCP): só este endereço exato. */
const CHATGPT_REDIRECTS = new Set(["https://chatgpt.com/connector_platform_oauth_redirect"]);
const LOOPBACK_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

export function isAllowedMcpRedirect(uri: string): boolean {
  let url: URL;
  try {
    url = new URL(uri);
  } catch {
    return false;
  }
  if (url.username || url.password || url.hash) return false;
  if (url.protocol === "https:" && CLAUDE_HOSTS.has(url.hostname) && !url.port) return true;
  if (CHATGPT_REDIRECTS.has(`${url.origin}${url.pathname}`) && !url.search) return true;
  if (url.protocol === "http:" && LOOPBACK_HOSTS.has(url.hostname)) return true;
  return false;
}

/** Domínio que aparece na tela de autorização ("vai devolver para claude.ai"). */
export function redirectHost(uri: string | null): string | null {
  if (!uri) return null;
  try {
    const url = new URL(uri);
    return LOOPBACK_HOSTS.has(url.hostname) ? "este computador" : url.hostname;
  } catch {
    return null;
  }
}
