import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { seedSegmentos } from "../src/server/seed/segmentos";
import { e2eDb, loginClienteByLink, resetE2eDatabase, setupPrestadorPintura } from "./helpers";

test.beforeEach(async () => {
  await resetE2eDatabase();
  await seedSegmentos(e2eDb());
  await setupPrestadorPintura();
});

test("cliente escolhe o serviço, entra pelo link do e-mail, se cadastra e pede orçamento com foto", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Reforma" }).click();
  await page.getByRole("link", { name: /Pintura/ }).click();

  // Sem login: vai para o login do cliente e volta para o pedido.
  await expect(page).toHaveURL(/\/cliente\/entrar\?next=/);
  await loginClienteByLink(page, "ana@exemplo.com");

  await expect(page).toHaveURL(/\/cliente\/cadastro/);
  await page.getByLabel("Seu nome").fill("Ana Souza");
  await page.getByLabel("Telefone / WhatsApp").fill("(11) 91234-5678");
  await page.getByRole("button", { name: "Continuar" }).click();

  await expect(page).toHaveURL(/\/orcamento\?segmento=reforma&subsegmento=pintura/);
  await expect(page.getByRole("heading", { name: "Pedido de orçamento: Pintura" })).toBeVisible();

  await page.getByLabel("Cidade").selectOption({ label: "São Paulo/SP" });
  await page.getByLabel("Bairro").fill("Moema");
  await page
    .getByLabel("O que você precisa?")
    .fill("Pintar a sala e dois quartos, paredes brancas.");
  await page.getByLabel("Em até 1 semana").check();
  const foto = await sharp({ create: { width: 800, height: 600, channels: 3, background: "#c87" } })
    .jpeg()
    .toBuffer();
  await page
    .getByLabel(/Fotos/)
    .setInputFiles({ name: "sala.jpg", mimeType: "image/jpeg", buffer: foto });
  await page.getByRole("button", { name: "Pedir orçamento" }).click();

  await expect(page).toHaveURL(/\/cliente\/pedidos\/\d+\?enviado=1/, { timeout: 20_000 });
  await expect(page.getByRole("status").filter({ hasText: "Pedido enviado!" })).toBeVisible();
  await expect(page.getByText("Moema, São Paulo/SP")).toBeVisible();
  const img = page.getByTestId("foto-pedido");
  await expect(img).toHaveCount(1);
  await expect
    .poll(() => img.evaluate((el: HTMLImageElement) => el.naturalWidth))
    .toBeGreaterThan(0);

  // A foto não abre sem login.
  const src = await img.getAttribute("src");
  const anon = await page.context().browser()!.newContext();
  const res = await anon.request.get(new URL(src!, page.url()).toString());
  expect(res.status()).toBe(401);
  await anon.close();

  await page.goto("/cliente");
  await expect(page.getByTestId("pedido")).toHaveCount(1);
  await expect(page.getByTestId("pedido")).toContainText("Aberto");
});

test("dono não entra pelo link mágico", async ({ page }) => {
  const db = e2eDb();
  await db.user.create({
    data: {
      id: crypto.randomUUID(),
      email: "dono@exemplo.com",
      name: "Dono",
      role: "dono",
      emailVerified: true,
    },
  });
  await page.goto("/cliente/entrar");
  await page.getByLabel("Seu e-mail").fill("dono@exemplo.com");
  await page.getByRole("button", { name: "Receber link para entrar" }).click();
  await expect(page.getByRole("status").filter({ hasText: "Pronto!" })).toBeVisible();
  await page.waitForTimeout(1000);
  const { lastEmailTo } = await import("./helpers");
  expect(lastEmailTo("dono@exemplo.com")).toBeUndefined();
});
