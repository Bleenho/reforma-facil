/**
 * Sessão simulada para testar server actions fora do Next. Use junto com:
 *
 *   vi.mock("next/headers", () => import("@/test/next-mocks").then((m) => m.headersMock));
 *   vi.mock("next/cache", () => import("@/test/next-mocks").then((m) => m.cacheMock));
 *   vi.mock("@/server/auth/auth", () => import("@/test/next-mocks").then((m) => m.authMock));
 */
let currentUserId: string | null = null;

export function setSessionUser(userId: string | null) {
  currentUserId = userId;
}

export function currentSession() {
  return currentUserId
    ? { user: { id: currentUserId }, session: { token: `token-${currentUserId}` } }
    : null;
}

/** Erro que o redirect() do Next lança: devolve o destino. */
export function redirectTarget(error: unknown): string | null {
  const digest = (error as { digest?: string } | null)?.digest;
  if (typeof digest !== "string" || !digest.startsWith("NEXT_REDIRECT")) return null;
  return digest.split(";")[2] ?? null;
}

/** Roda a action e devolve para onde ela redirecionou (ou null se não redirecionou). */
export async function redirectOf(run: () => Promise<unknown>): Promise<string | null> {
  try {
    await run();
    return null;
  } catch (error) {
    const target = redirectTarget(error);
    if (target === null) throw error;
    return target;
  }
}
