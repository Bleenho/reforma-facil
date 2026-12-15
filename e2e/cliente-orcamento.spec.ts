import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { seedSegmentos } from "../src/server/seed/segmentos";
import {
  createUser,
  e2eDb,
  loginClienteByLink,
  resetE2eDatabase,
  setupPrestadorPintura,
} from "./helpers";

test.beforeEach(async () => {
  await resetE2eDatabase();
  await seedSegmentos(e2eDb());
  await setupPrestadorPintura();
});

const FORM = {
  descricao: "Pintar a sala e dois quartos, paredes brancas.",
};

async function preencherPedido(page: import("@playwright/test").Page) {
  await page.getByLabel("Cidade").selectOption({ label: "São Paulo/SP" });
  await page.getByLabel("Bairro").fill("Moema");
  await page.getByLabel("O que você precisa?").fill(FORM.descricao);
  await page.getByLabel("Em até 1 semana").check();
}

test("visitante pede orçamento sem login: preenche, envia foto, cria a conta no fim e cai logado no pedido", async ({
  page,
}) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/");
  await page.getByRole("button", { name: "Reforma" }).click();
  await page.getByRole("link", { name: /Pintura/ }).click();

  // Sem login: o formulário abre direto.
  await expect(page).toHaveURL(/\/orcamento\?segmento=reforma&subsegmento=pintura/);
  await expect(page.getByRole("heading", { name: "Pedido de orçamento: Pintura" })).toBeVisible();
  await preencherPedido(page);

  const foto = await sharp({ create: { width: 800, height: 600, channels: 3, background: "#c87" } })
    .jpeg()
    .toBuffer();
  await page
    .getByLabel(/Fotos/)
    .setInputFiles({ name: "sala.jpg", mimeType: "image/jpeg", buffer: foto });
  await expect(page.getByRole("img", { name: "Foto 1" })).toBeVisible();

  await page.getByLabel("Seu nome").fill("Ana Souza");
  await page.getByLabel("WhatsApp").fill("(11) 91234-5678");
  await page.getByLabel("E-mail", { exact: true }).fill("ana@exemplo.com");
  await page.getByLabel("Crie uma senha").fill("senha-da-ana-123");
  await page.getByRole("button", { name: "Pedir orçamento" }).click();

  await expect(page).toHaveURL(/\/cliente\/pedidos\/\d+\?enviado=1/, { timeout: 20_000 });
  await expect(page.getByRole("status").filter({ hasText: "Pedido enviado!" })).toBeVisible();
  await expect(page.getByText("Moema, São Paulo/SP")).toBeVisible();
  // Aviso discreto para confirmar o e-mail; nada trava.
  await expect(page.getByText(/Confirme seu e-mail/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Reenviar link" })).toBeVisible();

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

test("Já tenho conta: entra com e-mail e senha e volta ao formulário com o preenchimento salvo", async ({
  page,
}) => {
  await createUser({
    email: "bia@exemplo.com",
    password: "senha-da-bia-123",
    role: "cliente",
    name: "Bia Lima",
  });
  await e2eDb().clientePerfil.create({
    data: {
      user: { connect: { email: "bia@exemplo.com" } },
      nome: "Bia Lima",
      telefone: "5511911112222",
    },
  });
  await page.setViewportSize({ width: 375, height: 800 });
  await page.goto("/orcamento?segmento=reforma&subsegmento=pintura");
  await preencherPedido(page);
  await page.getByRole("link", { name: "Já tenho conta" }).click();

  await expect(page).toHaveURL(/\/cliente\/entrar\?next=/);
  await page.getByLabel("E-mail da sua conta").fill("bia@exemplo.com");
  await page.getByLabel("Sua senha").fill("senha-da-bia-123");
  await page.getByRole("button", { name: "Entrar com senha" }).click();

  await expect(page).toHaveURL(/\/orcamento\?segmento=reforma&subsegmento=pintura/);
  await expect(page.getByLabel("Bairro")).toHaveValue("Moema");
  await expect(page.getByLabel("O que você precisa?")).toHaveValue(FORM.descricao);
  // Cliente logado não vê a etapa de conta.
  await expect(page.getByLabel("Crie uma senha")).toHaveCount(0);
  // Logado, o topo (tema + "Meus pedidos") cabe em 375 px: nada vaza para o lado
  // nem empurra o botão do rodapé para fora da tela.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.getByRole("button", { name: "Pedir orçamento" }).click();
  await expect(page).toHaveURL(/\/cliente\/pedidos\/\d+\?enviado=1/, { timeout: 20_000 });
  // Quem já tinha e-mail confirmado não vê o aviso.
  await expect(page.getByText(/Confirme seu e-mail/)).toHaveCount(0);
});

test("cliente entra pelo link do e-mail, se cadastra e pede orçamento logado", async ({ page }) => {
  await page.goto("/cliente/entrar?next=/orcamento?segmento=reforma%26subsegmento=pintura");
  await loginClienteByLink(page, "carla@exemplo.com");
  await expect(page).toHaveURL(/\/cliente\/cadastro/);
  await page.getByLabel("Seu nome").fill("Carla Dias");
  await page.getByLabel("Telefone / WhatsApp").fill("(11) 91234-5678");
  await page.getByRole("button", { name: "Continuar" }).click();

  await expect(page).toHaveURL(/\/orcamento\?segmento=reforma&subsegmento=pintura/);
  await preencherPedido(page);
  await expect(page.getByLabel("Crie uma senha")).toHaveCount(0);
  await page.getByRole("button", { name: "Pedir orçamento" }).click();
  await expect(page).toHaveURL(/\/cliente\/pedidos\/\d+\?enviado=1/, { timeout: 20_000 });
  await expect(page.getByText(/Confirme seu e-mail/)).toHaveCount(0);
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
