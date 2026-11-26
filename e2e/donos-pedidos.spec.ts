import { expect, test } from "@playwright/test";
import { seedSegmentos } from "../src/server/seed/segmentos";
import {
  createClienteComPedido,
  createUser,
  e2eDb,
  loginAs,
  openMenuIfCollapsed,
  resetE2eDatabase,
  setupPrestadorPintura,
} from "./helpers";

test.beforeEach(async () => {
  await resetE2eDatabase();
  await seedSegmentos(e2eDb());
  await setupPrestadorPintura();
});

test("dono vê o painel, a lista com filtro e o detalhe completo do pedido", async ({ page }) => {
  const { pedidoId } = await createClienteComPedido();
  await createUser({ email: "dono@exemplo.com", password: "senha-certa-123", name: "Pablo" });
  await loginAs(page, "dono@exemplo.com", "senha-certa-123");

  await expect(page.getByTestId("painel")).toContainText("Abertos (ninguém pegou)");
  await expect(page.getByTestId("painel").getByText("1").first()).toBeVisible();

  await openMenuIfCollapsed(page);
  await page
    .getByRole("navigation", { name: "Menu principal" })
    .getByRole("link", { name: "Pedidos" })
    .click();
  await expect(page.getByTestId("pedido-dono")).toHaveCount(1);
  await expect(page.getByTestId("pedido-dono")).toContainText("Ninguém pegou ainda");

  await page.getByLabel("Status").selectOption("concluido");
  await page.getByRole("button", { name: "Filtrar" }).click();
  await expect(page.getByTestId("pedido-dono")).toHaveCount(0);
  await page.getByRole("link", { name: "Limpar" }).click();

  await page.getByTestId("pedido-dono").click();
  await expect(page).toHaveURL(new RegExp(`/donos/pedidos/${pedidoId}$`));
  await expect(page.getByText("Ana Souza").first()).toBeVisible();
  await expect(page.getByText("(11) 91234-5678")).toBeVisible();
  await expect(page.getByTestId("historico")).toHaveCount(1);
});
