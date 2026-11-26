import { getSessionCookie } from "better-auth/cookies";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Checagem otimista: sem cookie de sessão, nem abre a área logada.
 * A checagem de verdade (sessão válida e papel) é feita no servidor,
 * em cada página, action e rota (requireRole / requireRoleApi).
 */
const LOGIN_FOR_PREFIX: [prefix: string, login: string][] = [
  ["/donos", "/entrar"],
  ["/prestador", "/entrar"],
  ["/trocar-senha", "/entrar"],
  ["/cliente", "/cliente/entrar"],
];

/**
 * "www.dominio.com.br/x" -> "https://dominio.com.br/x" (um endereço só, para o
 * login e os cookies valerem num lugar). null quando não é www.
 */
export function wwwRedirectTarget(host: string | null, pathAndQuery: string): string | null {
  if (!host) return null;
  const hostname = host.toLowerCase().split(":")[0]!;
  if (!hostname.startsWith("www.") || hostname.length <= 4) return null;
  return `https://${hostname.slice(4)}${pathAndQuery}`;
}

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  const www = wwwRedirectTarget(request.headers.get("host"), `${pathname}${search}`);
  if (www) return NextResponse.redirect(www, 308);

  if (pathname.startsWith("/cliente/entrar")) return NextResponse.next();
  const match = LOGIN_FOR_PREFIX.find(
    ([prefix]) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
  if (!match) return NextResponse.next();
  if (getSessionCookie(request)) return NextResponse.next();
  return NextResponse.redirect(new URL(match[1], request.url));
}

export const config = {
  // Todas as rotas menos os arquivos estáticos do Next (o www vale para tudo).
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
