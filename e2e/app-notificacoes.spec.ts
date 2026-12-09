import { expect, test } from "@playwright/test";
import { seedSegmentos } from "../src/server/seed/segmentos";
import {
  createClienteComPedido,
  createUser,
  e2eDb,
  loginAs,
  loginClienteByLink,
  resetE2eDatabase,
  setupPrestadorPintura,
} from "./helpers";

const SHOTS = process.env.E2E_SHOTS_DIR;

// O Chromium dos testes informa as notificações como bloqueadas (mesmo com permissão
// concedida). A ativação de verdade é testada à mão num navegador comum.
const PASSO_NOTIFICACAO = /Ativar notificações|bloqueadas neste aparelho/;

test.beforeEach(async () => {
  await resetE2eDatabase();
  await seedSegmentos(e2eDb());
  await setupPrestadorPintura();
});

test("o site é instalável: manifest e service worker no ar", async ({ request }) => {
  const manifest = await request.get("/manifest.webmanifest");
  expect(manifest.ok()).toBe(true);
  const json = await manifest.json();
  expect(json.display).toBe("standalone");
  expect(json.start_url).toBe("/app");

  const sw = await request.get("/sw.js");
  expect(sw.ok()).toBe(true);
  expect(sw.headers()["cache-control"]).toContain("no-cache");
  expect(await sw.text()).toContain("notificationclick");

  for (const icon of json.icons as { src: string }[]) {
    expect((await request.get(icon.src)).ok(), icon.src).toBe(true);
  }
});

test("prestador vê o convite para instalar e ativar; 'Agora não' esconde", async ({ page }) => {
  await loginAs(page, "pintor@exemplo.com", "senha-certa-123");
  await expect(page).toHaveURL(/\/prestador$/);
  const convite = page.getByTestId("convite-app");
  await expect(convite).toBeVisible();
  await expect(convite).toContainText("Instale o aplicativo");
  await expect(convite).toContainText("Ative as notificações");
  await expect(convite.getByText(PASSO_NOTIFICACAO).first()).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/convite-prestador.png`, fullPage: true });

  await convite.getByRole("button", { name: "Agora não" }).click();
  await expect(convite).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("heading", { name: /Olá/ })).toBeVisible();
  await expect(page.getByTestId("convite-app")).toHaveCount(0);

  // Passados os 7 dias, o convite volta (ainda falta instalar e ativar).
  await page.evaluate(() => localStorage.setItem("dfr-app-convite-ate", String(Date.now() - 1)));
  await page.reload();
  await expect(page.getByTestId("convite-app")).toBeVisible();

  // Em Minha conta o lugar de ativar e testar continua lá.
  await page.goto("/prestador/conta");
  const conta = page.getByTestId("notificacoes-conta");
  await expect(conta).toContainText("Aplicativo e notificações");
  await expect(conta.getByText(PASSO_NOTIFICACAO).first()).toBeVisible();
  if (SHOTS) await page.screenshot({ path: `${SHOTS}/conta-prestador.png`, fullPage: true });
});

test("cliente também vê o convite no Início", async ({ page }) => {
  await createClienteComPedido();
  await page.goto("/cliente/entrar");
  await loginClienteByLink(page, "ana@exemplo.com");
  await page.goto("/cliente");
  await expect(page.getByTestId("convite-app")).toBeVisible();
  await page.goto("/cliente/conta");
  await expect(page.getByTestId("notificacoes-conta")).toBeVisible();
});

test("o app instalado abre na área de quem está logado", async ({ page }) => {
  await page.goto("/app");
  await expect(page).toHaveURL(/\/$/);
  await loginAs(page, "pintor@exemplo.com", "senha-certa-123");
  await page.goto("/app");
  await expect(page).toHaveURL(/\/prestador$/);
});

test("dono tem a seção de notificações em Minha conta, sem convite", async ({ page }) => {
  await createUser({ email: "dono@exemplo.com", password: "senha-certa-123", role: "dono" });
  await loginAs(page, "dono@exemplo.com", "senha-certa-123");
  await expect(page.getByTestId("convite-app")).toHaveCount(0);
  await page.goto("/donos/conta");
  await expect(page.getByTestId("notificacoes-conta")).toContainText("Aplicativo e notificações");
});
