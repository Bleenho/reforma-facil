import { expect, test } from "@playwright/test";
import {
  createUser,
  firstLink,
  lastEmailTo,
  openMenuIfCollapsed,
  resetE2eDatabase,
} from "./helpers";

const INITIAL = "senha-inicial-123";
const NEW = "minha-senha-nova-456";

test.beforeEach(async () => {
  await resetE2eDatabase();
});

async function login(page: import("@playwright/test").Page, email: string, password: string) {
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
}

test("primeiro acesso do dono: troca obrigatória, área dos donos e sair", async ({ page }) => {
  await createUser({
    email: "dono@exemplo.com",
    password: INITIAL,
    name: "Pablo",
    mustChangePassword: true,
  });

  await page.goto("/donos");
  await expect(page).toHaveURL(/\/entrar$/);

  await login(page, "dono@exemplo.com", INITIAL);
  await expect(page).toHaveURL(/\/trocar-senha$/);

  // URL direta continua presa na troca de senha.
  await page.goto("/donos");
  await expect(page).toHaveURL(/\/trocar-senha$/);

  await page.getByLabel("Senha atual").fill(INITIAL);
  await page.getByLabel("Nova senha", { exact: true }).fill(NEW);
  await page.getByLabel("Repita a nova senha").fill(NEW);
  await page.getByRole("button", { name: "Salvar nova senha" }).click();

  await expect(page).toHaveURL(/\/donos$/);
  await expect(page.getByRole("heading", { name: "Olá, Pablo" })).toBeVisible();

  await openMenuIfCollapsed(page);
  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL(/\/entrar$/);
  await page.goto("/donos");
  await expect(page).toHaveURL(/\/entrar$/);
});

test("senha errada mostra erro genérico", async ({ page }) => {
  await createUser({ email: "dono@exemplo.com", password: INITIAL });
  await login(page, "dono@exemplo.com", "senha-errada-000");
  await expect(
    page.getByRole("alert").filter({ hasText: "E-mail ou senha incorretos" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/entrar$/);
});

test("prestador não entra na área dos donos", async ({ page }) => {
  await createUser({ email: "p@exemplo.com", password: INITIAL, role: "prestador" });
  await login(page, "p@exemplo.com", INITIAL);
  await expect(page).toHaveURL(/\/prestador$/);
  await page.goto("/donos");
  await expect(page).toHaveURL(/\/acesso-negado$/);
});

test("esqueci a senha: link por e-mail cria nova senha e só funciona uma vez", async ({ page }) => {
  await createUser({ email: "dono@exemplo.com", password: INITIAL });

  await page.goto("/esqueci-senha");
  await page.getByLabel("E-mail").fill("dono@exemplo.com");
  await page.getByRole("button", { name: "Enviar link" }).click();
  await expect(page.getByRole("status")).toContainText("Se este e-mail tiver cadastro");

  await expect.poll(() => lastEmailTo("dono@exemplo.com")).toBeTruthy();
  const link = firstLink(lastEmailTo("dono@exemplo.com")!.text);

  await page.goto(link);
  await page.getByLabel("Nova senha", { exact: true }).fill(NEW);
  await page.getByLabel("Repita a nova senha").fill(NEW);
  await page.getByRole("button", { name: "Criar nova senha" }).click();
  await expect(page.getByRole("status")).toContainText("Senha criada");

  await page.goto(link);
  await expect(
    page.getByRole("alert").filter({ hasText: "Este link não vale mais" }),
  ).toBeVisible();

  await login(page, "dono@exemplo.com", NEW);
  await expect(page).toHaveURL(/\/donos$/);
});
