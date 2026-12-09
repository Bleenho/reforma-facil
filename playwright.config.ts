import { generateKeyPairSync } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";

// Porta própria dos testes e2e, para não aproveitar outro app rodando na 3000.
const PORT = Number(process.env.E2E_PORT ?? 3100);
const isCI = !!process.env.CI;

// Banco próprio dos e2e (local). Nunca o de produção.
export const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ??
  "postgresql://reforma:reforma@localhost:5440/reforma_e2e?schema=reforma_facil";
export const E2E_MAILBOX_DIR = ".dev-emails-e2e";
export const E2E_BASE_URL = `http://127.0.0.1:${PORT}`;

// Chaves VAPID só para os e2e, geradas a cada execução (nunca gravadas em arquivo).
function vapidKeys() {
  const { publicKey, privateKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const pub = publicKey.export({ format: "jwk" });
  const priv = privateKey.export({ format: "jwk" });
  const raw = Buffer.concat([
    Buffer.from([4]),
    Buffer.from(pub.x!, "base64url"),
    Buffer.from(pub.y!, "base64url"),
  ]);
  return { publicKey: raw.toString("base64url"), privateKey: priv.d! };
}
const VAPID = vapidKeys();

export default defineConfig({
  testDir: "./e2e",
  globalSetup: "./e2e/global-setup.ts",
  // Os testes mexem no mesmo banco: um de cada vez.
  workers: 1,
  fullyParallel: false,
  forbidOnly: isCI,
  retries: isCI ? 1 : 0,
  reporter: isCI ? "github" : "list",
  timeout: 60_000,
  // Máquina carregada (build rodando junto) deixa o servidor de desenvolvimento lento.
  expect: { timeout: 15_000 },
  use: {
    baseURL: E2E_BASE_URL,
    trace: "on-first-retry",
  },
  // Celular primeiro: o projeto principal é um celular.
  projects: [
    { name: "celular", use: { ...devices["Pixel 7"] } },
    {
      name: "computador",
      use: { ...devices["Desktop Chrome"] },
      testMatch: /(home|menu)\.spec\.ts/,
    },
  ],
  webServer: {
    // Servidor de desenvolvimento: usa a caixa de e-mails local (/dev/emails) no lugar do Resend.
    command: `npm run dev -- --port ${PORT}`,
    url: E2E_BASE_URL,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      DATABASE_URL: E2E_DATABASE_URL,
      APP_URL: E2E_BASE_URL,
      BETTER_AUTH_URL: E2E_BASE_URL,
      DEV_MAILBOX_DIR: E2E_MAILBOX_DIR,
      DEV_UPLOADS_DIR: ".dev-uploads-e2e",
      GOOGLE_CLIENT_ID: "",
      GOOGLE_CLIENT_SECRET: "",
      R2_BUCKET: "",
      RESEND_API_KEY: "",
      EMAIL_FROM: "",
      VAPID_PUBLIC_KEY: VAPID.publicKey,
      VAPID_PRIVATE_KEY: VAPID.privateKey,
      VAPID_SUBJECT: "mailto:e2e@exemplo.com",
    },
  },
});
