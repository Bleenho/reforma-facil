import { beforeEach, describe, expect, it } from "vitest";
import { RESOURCE, resetWithMcpResource } from "@/test/oauth";
import { GET } from "./route";

const call = (path: string) =>
  GET(new Request(`http://localhost:3000/.well-known/${path}`), {
    params: Promise.resolve({ path: path.split("/") }),
  });

describe("/.well-known (descoberta OAuth do MCP)", () => {
  beforeEach(resetWithMcpResource);

  it("publica o recurso protegido /api/mcp e quem autoriza", async () => {
    const res = await call("oauth-protected-resource/api/mcp");
    expect(res.status).toBe(200);
    const body = (await res.json()) as { resource: string; authorization_servers: string[] };
    expect(body.resource).toBe(RESOURCE);
    expect(body.authorization_servers[0]).toBe("http://localhost:3000/api/auth");
  });

  it("publica o login OAuth só com authorization_code e refresh_token", async () => {
    const res = await call("oauth-authorization-server/api/auth");
    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      authorization_endpoint: string;
      grant_types_supported: string[];
    };
    expect(body.authorization_endpoint).toBe("http://localhost:3000/api/auth/oauth2/authorize");
    expect(body.grant_types_supported).not.toContain("client_credentials");
  });

  it("qualquer outro caminho: 404", async () => {
    expect((await call("security.txt")).status).toBe(404);
    expect((await call("change-password")).status).toBe(404);
  });
});
