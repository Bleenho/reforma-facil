import { describe, expect, it } from "vitest";
import { isAllowedMcpRedirect, redirectHost } from "./redirects";

describe("endereços de retorno do login do MCP", () => {
  it.each([
    "https://claude.ai/api/mcp/auth_callback",
    "https://claude.com/api/mcp/auth_callback",
    "https://chatgpt.com/connector_platform_oauth_redirect",
    "http://localhost:53682/callback",
    "http://127.0.0.1:9999/cb",
  ])("aceita %s", (uri) => expect(isAllowedMcpRedirect(uri)).toBe(true));

  it.each([
    "https://evil.example/cb",
    "https://claude.ai.evil.example/cb",
    "http://claude.ai/cb",
    "https://claude.ai:8443/cb",
    "https://user:pw@claude.ai/cb",
    "https://claude.ai/cb#x",
    "https://chatgpt.com/outra/rota",
    "https://chatgpt.com/connector_platform_oauth_redirect?next=https://evil.example",
    "https://chatgpt.com:444/connector_platform_oauth_redirect",
    "http://chatgpt.com/connector_platform_oauth_redirect",
    "https://chatgpt.com.evil.example/connector_platform_oauth_redirect",
    "javascript:alert(1)",
    "não é url",
  ])("recusa %s", (uri) => expect(isAllowedMcpRedirect(uri)).toBe(false));

  it("mostra o domínio na tela de autorização", () => {
    expect(redirectHost("https://claude.ai/cb")).toBe("claude.ai");
    expect(redirectHost("http://127.0.0.1:9999/cb")).toBe("este computador");
    expect(redirectHost("https://chatgpt.com/connector_platform_oauth_redirect")).toBe("chatgpt.com");
    expect(redirectHost(null)).toBeNull();
  });
});
