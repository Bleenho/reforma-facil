import { expect, test } from "@playwright/test";
import { createUser, loginAs, openMenuIfCollapsed, resetE2eDatabase } from "./helpers";

test.beforeEach(async () => {
  await resetE2eDatabase();
});

test("menu dos donos navega e destaca a tela atual", async ({ page }) => {
  await createUser({ email: "dono@exemplo.com", password: "senha-certa-123", name: "Pablo" });
  await loginAs(page, "dono@exemplo.com", "senha-certa-123");
  await expect(page).toHaveURL(/\/donos$/);

  const nav = page.getByRole("navigation", { name: "Menu principal" });
  await openMenuIfCollapsed(page);
  await expect(nav.getByRole("link", { name: "Início" })).toHaveAttribute("aria-current", "page");

  await nav.getByRole("link", { name: "Minha conta" }).click();
  await expect(page).toHaveURL(/\/donos\/conta$/);
  await expect(page.getByRole("heading", { name: "Minha conta" })).toBeVisible();

  await openMenuIfCollapsed(page);
  await expect(nav.getByRole("link", { name: "Minha conta" })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(nav.getByRole("link", { name: "Início" })).not.toHaveAttribute(
    "aria-current",
    "page",
  );

  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
