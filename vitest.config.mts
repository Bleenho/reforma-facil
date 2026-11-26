import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

// Os testes nunca usam o DATABASE_URL do .env.local: só o banco de teste local.
// Mesmo padrão de src/test/database-url.ts (usado pelo global-setup).
const testDatabaseUrl =
  process.env.DATABASE_URL_TEST ??
  "postgresql://reforma:reforma@localhost:5440/reforma_test?schema=reforma_facil";
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    environment: "node",
    setupFiles: ["./src/test/setup.ts"],
    env: {
      NODE_ENV: "test",
      DATABASE_URL: testDatabaseUrl,
      APP_URL: "http://localhost:3000",
      BETTER_AUTH_URL: "http://localhost:3000",
      BETTER_AUTH_SECRET: "segredo-de-teste-com-mais-de-32-caracteres-0000",
      LOGIN_MAX_ATTEMPTS: "5",
      LOGIN_LOCK_MINUTES: "15",
    },
    restoreMocks: true,
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["src/**/*.test.{ts,tsx}", "prisma/**/*.test.ts"],
          exclude: ["src/**/*.db.test.ts"],
        },
      },
      {
        // Testes com banco: um arquivo por vez, porque todos usam o mesmo banco de teste.
        extends: true,
        test: {
          name: "db",
          globalSetup: ["./src/test/global-setup.ts"],
          include: ["src/**/*.db.test.ts"],
          fileParallelism: false,
          testTimeout: 20_000,
        },
      },
    ],
  },
});
