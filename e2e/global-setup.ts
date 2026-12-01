import { execSync } from "node:child_process";
import { rmSync } from "node:fs";
import { E2E_DATABASE_URL, E2E_MAILBOX_DIR } from "../playwright.config";
import { assertLocalDatabase } from "../src/test/global-setup";

/** Prepara o banco dos e2e: aplica as migrations e começa vazio. */
export default async function globalSetup() {
  assertLocalDatabase(E2E_DATABASE_URL);
  process.env.DATABASE_URL = E2E_DATABASE_URL;
  execSync("npx prisma migrate deploy", {
    stdio: "inherit",
    env: { ...process.env, DATABASE_URL: E2E_DATABASE_URL },
  });
  rmSync(E2E_MAILBOX_DIR, { recursive: true, force: true });
}
