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

const dateIn = (days: number) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo" }).format(
    new Date(Date.now() + days * 24 * 60 * 60 * 1000),
  );

test.beforeEach(async () => {
  await resetE2eDatabase();
  await seedSegmentos(e2eDb());
  await setupPrestadorPintura();
});

test("orçamento até a conclusão: prestador orça, cliente aceita, prestador marca feito, cliente confirma", async ({
  page,
  browser,
}) => {
  const { pedidoId } = await createClienteComPedido();
  await loginAs(page, "pintor@exemplo.com", "senha-certa-123");
  await page.goto(`/prestador/pedidos/${pedidoId}`);
  await page.getByRole("button", { name: "Pegar pedido" }).click();
  await expect(page.getByRole("heading", { name: "Contato do cliente" })).toBeVisible();

  const neg = page.getByTestId("negociacao");
  await neg.getByLabel("Valor (R$)").fill("1.500,00");
  await neg.getByLabel("Data 1").fill(dateIn(5));
  await neg.getByRole("button", { name: "+ Outra data" }).click();
  await neg.getByLabel("Data 2").fill(dateIn(7));
  await neg.getByLabel("Observação (opcional)").fill("Material incluso.");
  await neg.getByRole("button", { name: "Enviar orçamento" }).click();
  await expect(neg.getByTestId("orcamento")).toContainText("Aguardando o cliente");

  const ctx = await browser.newContext();
  const cliente = await ctx.newPage();
  await cliente.goto(`/cliente/entrar?next=/cliente/pedidos/${pedidoId}`);
  await loginClienteByLink(cliente, "ana@exemplo.com");
  const negC = cliente.getByTestId("negociacao");
  await expect(negC.getByTestId("orcamento")).toContainText("1.500,00");
  await negC.getByRole("radio").nth(1).check();
  await negC.getByRole("button", { name: /Aceitar R\$/ }).click();
  await expect(negC.getByTestId("negocio")).toContainText("Negócio fechado");

  await page.reload();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Marcar serviço como feito" }).click();
  await expect(
    page.getByRole("region", { name: "Orçamento" }).getByTestId("negocio"),
  ).toContainText("marcou como feito");

  await cliente.reload();
  await cliente.getByRole("button", { name: "Confirmar que o serviço foi concluído" }).click();
  await expect(
    cliente.getByRole("region", { name: "Orçamento" }).getByTestId("negocio"),
  ).toContainText("Serviço concluído");
  await cliente.goto("/cliente/avisos");
  await expect(cliente.getByTestId("aviso").first()).toContainText("Deixe sua avaliação");

  // Avaliação, resposta e moderação (objetivo 10)
  await cliente.goto(`/cliente/pedidos/${pedidoId}#avaliar`);
  const av = cliente.getByTestId("avaliacao");
  await av.getByLabel("5 estrelas").check();
  await av.getByLabel("Comentário (opcional)").fill("Ótimo trabalho, recomendo!");
  await av.getByRole("button", { name: "Enviar avaliação" }).click();
  await expect(av).toContainText("Ótimo trabalho, recomendo!");

  await page.reload();
  await page.getByLabel("Sua resposta (uma vez só)").fill("Obrigado pela confiança!");
  await page.getByRole("button", { name: "Responder" }).click();
  await expect(page.getByTestId("resposta-avaliacao")).toContainText("Obrigado pela confiança!");

  const prestadorId = (await e2eDb().prestador.findFirstOrThrow()).id;
  await cliente.goto(`/perfil/prestador/${prestadorId}`);
  await expect(cliente.getByTestId("comentario")).toHaveCount(1);
  await expect(cliente.getByTestId("resumo-avaliacoes")).toContainText("5");

  const donoCtx = await browser.newContext();
  const dono = await donoCtx.newPage();
  await createUser({ email: "dono@exemplo.com", password: "senha-certa-123" });
  await loginAs(dono, "dono@exemplo.com", "senha-certa-123");
  await dono.goto("/donos/comentarios");
  const item = dono.getByTestId("comentario-moderacao");
  await item.getByText("Ocultar", { exact: true }).click();
  await item.getByLabel("Motivo (obrigatório)").fill("Teste de moderação");
  await item.getByRole("button", { name: "Ocultar comentário" }).click();
  await expect(item).toContainText("Oculto");
  await expect(item).toContainText("Teste de moderação");

  await cliente.reload();
  await expect(cliente.getByTestId("comentario")).toHaveCount(0);
  await expect(cliente.getByText("Ainda sem avaliações.")).toBeVisible();
  await donoCtx.close();
  await ctx.close();
});

test("plano de pagamento: prestador monta Entrada + restante, cliente vê antes de aceitar e o negócio guarda as parcelas", async ({
  page,
  browser,
}) => {
  const { pedidoId } = await createClienteComPedido();
  await loginAs(page, "pintor@exemplo.com", "senha-certa-123");
  await page.goto(`/prestador/pedidos/${pedidoId}`);
  await page.getByRole("button", { name: "Pegar pedido" }).click();
  await expect(page.getByRole("heading", { name: "Contato do cliente" })).toBeVisible();

  const neg = page.getByTestId("negociacao");
  await neg.getByLabel("Valor (R$)").fill("1.000,00");
  await neg.getByLabel("Data 1").fill(dateIn(5));
  await neg.getByLabel("Modelo").selectOption("entrada_restante");
  await expect(neg.getByTestId("plano-resumo")).toContainText("nada sobra nem falta");
  // O modelo pronto sugere 30% de entrada (R$ 300,00 + R$ 700,00). Com a entrada em
  // R$ 400,00 a soma passa do total, e a tela avisa; ajustando a conclusão, fecha.
  await neg.locator("#plano-v-0").fill("400,00");
  await expect(neg.getByTestId("plano-resumo")).toContainText("Passou R$ 100,00");
  await neg.locator("#plano-v-1").fill("600,00");
  await expect(neg.getByTestId("plano-resumo")).toContainText("nada sobra nem falta");
  await neg.getByRole("button", { name: "Enviar orçamento" }).click();
  await expect(neg.getByTestId("orcamento")).toContainText("Aguardando o cliente");
  await expect(neg.getByTestId("orcamento").getByTestId("plano-pagamento")).toContainText(
    "Entrada",
  );

  const ctx = await browser.newContext();
  const cliente = await ctx.newPage();
  await cliente.goto(`/cliente/entrar?next=/cliente/pedidos/${pedidoId}`);
  await loginClienteByLink(cliente, "ana@exemplo.com");
  const negC = cliente.getByTestId("negociacao");
  const plano = negC.getByTestId("orcamento").getByTestId("plano-pagamento");
  await expect(plano).toContainText("Entrada");
  await expect(plano).toContainText("400,00");
  await expect(plano).toContainText("Na conclusão");
  await expect(plano).toContainText("600,00");
  await negC.getByRole("button", { name: /Aceitar R\$/ }).click();

  const parcelas = negC.getByTestId("parcelas");
  await expect(parcelas.getByTestId("parcela")).toHaveCount(2);
  await expect(parcelas.getByTestId("parcela").first()).toContainText("Liberada");

  // O prestador marca a entrada como paga.
  await page.reload();
  const pag = page.getByTestId("parcelas").getByTestId("parcela").first();
  page.once("dialog", (d) => d.accept());
  await pag.getByRole("button", { name: "Marcar como paga" }).click();
  await expect(pag).toContainText("Paga");
  await ctx.close();
});
