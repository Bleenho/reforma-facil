import { headers } from "next/headers";

/**
 * IP do cliente para os limites de tentativas. Usa só o cabeçalho que o proxy
 * confiável grava (Traefik do Dokploy: X-Real-Ip; com Cloudflare em modo proxy:
 * CF-Connecting-IP), configurável em TRUSTED_IP_HEADER. Nunca o primeiro valor
 * do X-Forwarded-For, que o próprio cliente consegue inventar.
 */
export function clientIpFrom(h: Headers): string {
  const headerName = (process.env.TRUSTED_IP_HEADER || "x-real-ip").toLowerCase();
  const value = h.get(headerName)?.split(",")[0]?.trim();
  return value && value.length <= 64 ? value : "desconhecido";
}

export async function currentRequestHeaders(): Promise<Headers> {
  return new Headers(await headers());
}
