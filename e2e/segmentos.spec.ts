import { expect, test } from "@playwright/test";
import { seedSegmentos } from "../src/server/seed/segmentos";
import { createUser, e2eDb, loginAs, openMenuIfCollapsed, resetE2eDatabase } from "./helpers";

test.beforeEach(async () => {
  await resetE2eDatabase();
  await seedSegmentos(e2eDb());
});

test("dono cadastra segmento, subsegmento e pergunta, e desativa", async ({ page }) => {
  await createUser({ email: "dono@exemplo.com", password: "senha-certa-123" });
  await loginAs(page, "dono@exemplo.com", "senha-certa-123");
  await openMenuIfCollapsed(page);
  await page
    .getByRole("navigation", { name: "Menu principal" })
    .getByRole("link", { name: "Segmentos" })
    .click();
  await expect(page.getByRole("heading", { name: "Segmentos", level: 1 })).toBeVisible();
  await expect(page.getByTestId("segmento")).toHaveCount(4);

  // Novo segmento
  await page.getByText("Novo segmento", { exact: true }).click();
  await page.locator("#novo-segmento-nome").fill("Jardinagem");
  await page.getByRole("button", { name: "Criar segmento" }).click();
  await expect(page.getByTestId("segmento")).toHaveCount(5);
  const jardinagem = page.getByTestId("segmento").filter({ hasText: "Jardinagem" });

  // Novo subsegmento
  await jardinagem.getByText("Novo subsegmento em Jardinagem").click();
  await jardinagem.locator('input[id^="novo-sub-"][name="nome"]').fill("Poda");
  await jardinagem.getByRole("button", { name: "Criar subsegmento" }).click();
  await expect(jardinagem.getByTestId("subsegmento").filter({ hasText: "Poda" })).toBeVisible();

  // Pergunta do subsegmento
  await jardinagem.getByRole("link", { name: "Perguntas (0)" }).click();
  await expect(page.getByRole("heading", { name: "Perguntas: Poda" })).toBeVisible();
  await page.locator("#nova-pergunta-texto").fill("Quantas árvores?");
  await page.locator("#nova-pergunta-tipo").selectOption("numero");
  await page.locator("#nova-pergunta-obrigatoria").check();
  await page.getByRole("button", { name: "Adicionar pergunta" }).click();
  await expect(page.getByTestId("pergunta").filter({ hasText: "Quantas árvores?" })).toContainText(
    "obrigatória",
  );

  // Desativar o segmento (confirmação do navegador aceita)
  await page.getByRole("link", { name: "← Voltar para segmentos" }).click();
  page.once("dialog", (dialog) => dialog.accept());
  await page
    .getByTestId("segmento")
    .filter({ hasText: "Jardinagem" })
    .getByRole("button", { name: "Desativar" })
    .first()
    .click();
  await expect(
    page.getByTestId("segmento").filter({ hasText: "Jardinagem" }).getByText("Inativo").first(),
  ).toBeVisible();
});

test("prestador não abre a tela de segmentos pela URL", async ({ page }) => {
  await createUser({ email: "p@exemplo.com", password: "senha-certa-123", role: "prestador" });
  await loginAs(page, "p@exemplo.com", "senha-certa-123");
  await page.goto("/donos/segmentos");
  await expect(page).toHaveURL(/\/acesso-negado$/);
});
