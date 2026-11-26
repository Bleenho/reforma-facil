import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/** Token aleatório forte para links (convite, redefinição, link mágico). Vai só no link. */
export function generateToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

/** Hash do token para guardar no banco. O token em claro nunca é gravado. */
export function hashToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}
