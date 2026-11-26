import { execSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";
import { testDatabaseUrl } from "./database-url";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]", "::1"]);

/** Recusa qualquer banco que não seja local: os testes nunca tocam produção. */
export function assertLocalDatabase(url: string) {
  let host: string;
  try {
    host = new URL(url).hostname;
  } catch {
    throw new Error("DATABASE_URL de teste inválida.");
  }
  if (!LOCAL_HOSTS.has(host)) {
    throw new Error(`Os testes só rodam contra banco local (recebido host "${host}").`);
  }
}

/**
 * Antes dos testes: se já existem migrations, aplica no banco de teste local.
 * Sem migrations (base do projeto), não faz nada e não precisa de banco.
 */
export default function setup() {
  const url = testDatabaseUrl;
  assertLocalDatabase(url);

  const dir = "prisma/migrations";
  const hasMigrations =
    existsSync(dir) && readdirSync(dir, { withFileTypes: true }).some((d) => d.isDirectory());
  if (!hasMigrations) return;

  execSync("npx prisma migrate deploy", {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: url },
  });
}
