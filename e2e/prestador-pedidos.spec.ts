import { expect, test } from "@playwright/test";
import { seedSegmentos } from "../src/server/seed/segmentos";
import {
  createClienteComPedido,
  e2eDb,
  loginAs,
  loginClienteByLink,
  resetE2eDatabase,
  setupPrestadorPintura,
} from "./helpers";

test.beforeEach(async () => {
  await resetE2eDatabase();
  await seedSegmentos(e2eDb());
  await setupPrestadorPintura();
});

test("prestador vê a fila, pega o pedido, conversa com o cliente e solta", async ({
  page,
  browser,
}) => {
  const { pedidoId } = await createClienteComPedido();

  await loginAs(page, "pintor@exemplo.com", "senha-certa-123");
  await page.goto("/prestador/fila");
  const card = page.getByTestId("pedido-fila");
  await expect(card).toHaveCount(1);
  await expect(card).toContainText("Moema, São Paulo/SP");
  await expect(page.getByText("Ana Souza")).toHaveCount(0);

  await card.getByRole("link").click();
  await expect(page).toHaveURL(new RegExp(`/prestador/pedidos/${pedidoId}$`));
  await expect(page.getByRole("heading", { name: "Contato do cliente" })).toHaveCount(0);
  const html = await page.content();
  expect(html).not.toContain("5511912345678");
  expect(html).not.toContain("ana@exemplo.com");
  expect(html).not.toContain("Ana Souza");

  await page.getByRole("button", { name: "Pegar pedido" }).click();
  await expect(page.getByRole("heading", { name: "Contato do cliente" })).toBeVisible();
  await expect(page.getByText("(11) 91234-5678")).toBeVisible();

  await page.getByLabel("Mensagem").fill("Olá! Posso passar amanhã às 10h?");
  await page.getByRole("button", { name: "Enviar", exact: true }).click();
  await expect(page.getByTestId("mensagem")).toHaveCount(1);

  // Cliente vê, responde e o texto aparece como texto (sem virar HTML).
  const ctx = await browser.newContext();
  const cliente = await ctx.newPage();
  await cliente.goto(`/cliente/entrar?next=/cliente/pedidos/${pedidoId}`);
  await loginClienteByLink(cliente, "ana@exemplo.com");
  await expect(cliente).toHaveURL(new RegExp(`/cliente/pedidos/${pedidoId}$`));
  await expect(cliente.getByText("Com prestador").first()).toBeVisible();
  await expect(cliente.getByRole("heading", { name: "Seu prestador" })).toBeVisible();
  await expect(cliente.getByTestId("mensagem")).toContainText("Posso passar amanhã");
  await cliente.getByLabel("Mensagem").fill("<b>Pode sim</b>");
  await cliente.getByRole("button", { name: "Enviar", exact: true }).click();
  await expect(cliente.getByTestId("mensagem").last()).toContainText("<b>Pode sim</b>");
  await expect(cliente.getByTestId("historico")).toHaveCount(2);

  // Prestador solta: pedido volta para a fila; cliente é avisado.
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Soltar pedido" }).click();
  await expect(page.getByRole("heading", { name: "Contato do cliente" })).toHaveCount(0);
  await page.goto("/prestador/fila");
  await expect(page.getByTestId("pedido-fila")).toHaveCount(1);

  await cliente.goto("/cliente/avisos");
  await expect(cliente.getByTestId("aviso").first()).toContainText("voltou para a fila");
  await ctx.close();
});

test("cliente cancela o pedido e ele sai da fila", async ({ page, browser }) => {
  const { pedidoId } = await createClienteComPedido();
  await page.goto(`/cliente/entrar?next=/cliente/pedidos/${pedidoId}`);
  await loginClienteByLink(page, "ana@exemplo.com");
  await page.getByText("Cancelar pedido", { exact: true }).click();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Cancelar este pedido" }).click();
  await expect(page.getByText("Cancelado").first()).toBeVisible();

  const ctx = await browser.newContext();
  const prestador = await ctx.newPage();
  await loginAs(prestador, "pintor@exemplo.com", "senha-certa-123");
  await prestador.goto("/prestador/fila");
  await expect(prestador.getByTestId("pedido-fila")).toHaveCount(0);
  await ctx.close();
});

test("pegar pela fila: quem chega depois vê a mensagem de que já foi pego", async ({
  page,
  browser,
}) => {
  const { pedidoId } = await createClienteComPedido();
  const db = e2eDb();
  const pintura = await db.subsegmento.findFirstOrThrow({ where: { nome: "Pintura" } });
  const cidade = await db.cidade.findUniqueOrThrow({ where: { slug: "sao-paulo-sp" } });
  const { createUser } = await import("./helpers");
  const outroId = await createUser({
    email: "outro@exemplo.com",
    password: "senha-certa-123",
    role: "prestador",
    name: "Outro Pintor",
  });
  await db.prestador.create({
    data: {
      userId: outroId,
      telefone: "5511911112222",
      documento: "52998224725",
      subsegmentos: { create: [{ subsegmentoId: pintura.id }] },
      cidades: { create: [{ cidadeId: cidade.id }] },
    },
  });

  await loginAs(page, "pintor@exemplo.com", "senha-certa-123");
  await page.goto("/prestador/fila");
  const ctx = await browser.newContext();
  const outro = await ctx.newPage();
  await loginAs(outro, "outro@exemplo.com", "senha-certa-123");
  await outro.goto("/prestador/fila");

  await page.getByTestId("pedido-fila").getByRole("button", { name: "Pegar pedido" }).click();
  await expect(page).toHaveURL(new RegExp(`/prestador/pedidos/${pedidoId}$`));

  await outro.getByTestId("pedido-fila").getByRole("button", { name: "Pegar pedido" }).click();
  await expect(outro.getByRole("alert").filter({ hasText: "já foi pego" })).toBeVisible();
  await outro.reload();
  await expect(outro.getByTestId("pedido-fila")).toHaveCount(0);
  await ctx.close();
});
