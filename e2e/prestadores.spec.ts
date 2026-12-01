import { expect, test } from "@playwright/test";
import { seedSegmentos } from "../src/server/seed/segmentos";
import { createUser, e2eDb, loginAs, openMenuIfCollapsed, resetE2eDatabase } from "./helpers";

test.beforeEach(async () => {
  await resetE2eDatabase();
  await seedSegmentos(e2eDb());
});

test("dono cadastra prestador, gera convite; prestador cria a senha e entra", async ({
  page,
  browser,
}) => {
  await createUser({ email: "dono@exemplo.com", password: "senha-certa-123" });
  await loginAs(page, "dono@exemplo.com", "senha-certa-123");

  await page.goto("/donos/prestadores");
  await page.getByRole("link", { name: "Novo prestador" }).click();
  await page.getByLabel("Nome").fill("Carlos Pintor");
  await page.getByLabel("E-mail (para entrar no app)").fill("carlos@exemplo.com");
  await page.getByLabel("Telefone / WhatsApp").fill("(11) 98765-4321");
  await page.getByLabel("CPF ou CNPJ").fill("529.982.247-25");
  await page.getByLabel("Pintura").check();
  await page.getByRole("button", { name: "Cadastrar prestador" }).click();

  await expect(page).toHaveURL(/\/donos\/prestadores\/\d+\?novo=1$/);
  await expect(page.getByRole("heading", { name: "Carlos Pintor" })).toBeVisible();

  await page.getByLabel("Cidade").fill("são paulo");
  await page.getByRole("button", { name: "Adicionar cidade" }).click();
  await expect(page.getByTestId("cidade")).toHaveText(/São Paulo\/SP/);

  await page.getByRole("button", { name: "Gerar convite" }).click();
  const link = (await page.getByTestId("link-convite").textContent())!.trim();
  expect(link).toMatch(/\/convite\/[\w-]{30,}$/);
  const whatsapp = page.getByRole("link", { name: "Enviar pelo WhatsApp" });
  await expect(whatsapp).toHaveAttribute("href", /^https:\/\/wa\.me\/5511987654321\?text=/);

  // Prestador, em outro navegador
  const context = await browser.newContext();
  const prestador = await context.newPage();
  await prestador.goto(link);
  await expect(prestador.getByRole("heading", { name: "Bem-vindo, Carlos Pintor" })).toBeVisible();
  await prestador.getByLabel("Crie uma senha").fill("senha-do-carlos-1");
  await prestador.getByLabel("Repita a senha").fill("senha-do-carlos-1");
  await prestador.getByRole("button", { name: "Criar senha" }).click();
  await expect(prestador.getByRole("status")).toContainText("Senha criada");

  // Link não funciona de novo
  await prestador.goto(link);
  await expect(
    prestador.getByRole("alert").filter({ hasText: "Este convite não vale mais" }),
  ).toBeVisible();

  await loginAs(prestador, "carlos@exemplo.com", "senha-do-carlos-1");
  await expect(prestador).toHaveURL(/\/prestador$/);
  await expect(prestador.getByRole("heading", { name: "Olá, Carlos Pintor" })).toBeVisible();
  await openMenuIfCollapsed(prestador);
  await expect(
    prestador
      .getByRole("navigation", { name: "Menu principal" })
      .getByRole("link", { name: "Pedidos abertos" }),
  ).toBeVisible();
  await prestador.goto("/donos");
  await expect(prestador).toHaveURL(/\/acesso-negado$/);
  await context.close();

  // Dono vê que o convite foi usado
  await page.reload();
  // Só no conteúdo da página: durante a recarga o servidor de desenvolvimento pode
  // manter por um instante uma cópia escondida da tela anterior.
  await expect(page.getByRole("main").getByText("O prestador já aceitou o convite")).toBeVisible();
});
