import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PrismaPg } from "@prisma/adapter-pg";
import { hash } from "@node-rs/argon2";
import { PrismaClient } from "../src/generated/prisma/client";
import { E2E_DATABASE_URL, E2E_MAILBOX_DIR } from "../playwright.config";

let prisma: PrismaClient | undefined;

/** Cliente Prisma do banco dos e2e (para preparar dados de cada teste). */
export function e2eDb(): PrismaClient {
  prisma ??= new PrismaClient({
    adapter: new PrismaPg({ connectionString: E2E_DATABASE_URL }, { schema: "reforma_facil" }),
  });
  return prisma;
}

export async function resetE2eDatabase() {
  const db = e2eDb();
  const tables = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'reforma_facil' AND tablename <> '_prisma_migrations'
  `;
  if (tables.length === 0) return;
  const list = tables.map((t) => `"reforma_facil"."${t.tablename}"`).join(", ");
  await db.$executeRawUnsafe(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`);
}

/** Cria dono ou prestador com senha. */
export async function createUser(options: {
  email: string;
  password: string;
  role?: "dono" | "prestador" | "cliente";
  name?: string;
  mustChangePassword?: boolean;
}) {
  const id = crypto.randomUUID();
  await e2eDb().user.create({
    data: {
      id,
      email: options.email,
      name: options.name ?? "Pessoa Teste",
      role: options.role ?? "dono",
      mustChangePassword: options.mustChangePassword ?? false,
      emailVerified: true,
      accounts: {
        create: {
          id: crypto.randomUUID(),
          accountId: id,
          providerId: "credential",
          password: await hash(options.password, {
            memoryCost: 19456,
            timeCost: 2,
            parallelism: 1,
          }),
        },
      },
    },
  });
  return id;
}

type StoredEmail = { id: string; to: string; subject: string; text: string };

/** Último e-mail enviado para o endereço (caixa de desenvolvimento dos e2e). */
export function lastEmailTo(to: string): StoredEmail | undefined {
  try {
    const all = JSON.parse(
      readFileSync(join(E2E_MAILBOX_DIR, "emails.json"), "utf8"),
    ) as StoredEmail[];
    return all.find((e) => e.to === to);
  } catch {
    return undefined;
  }
}

export function firstLink(text: string): string {
  const match = text.match(/https?:\/\/\S+/);
  if (!match) throw new Error("E-mail sem link.");
  return match[0];
}

/** No celular o menu fica recolhido: abre antes de clicar num item. */
export async function openMenuIfCollapsed(page: import("@playwright/test").Page) {
  const button = page.getByRole("button", { name: "Menu" });
  if (await button.isVisible()) await button.click();
}

export async function loginAs(
  page: import("@playwright/test").Page,
  email: string,
  password: string,
) {
  await page.goto("/entrar");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL((url) => !url.pathname.startsWith("/entrar"));
}

/** Cidade atendida por um prestador de Pintura (para o cliente poder escolher). */
export async function setupPrestadorPintura() {
  const db = e2eDb();
  const pintura = await db.subsegmento.findFirstOrThrow({ where: { nome: "Pintura" } });
  const cidade = await db.cidade.create({
    data: { nome: "São Paulo", uf: "SP", slug: "sao-paulo-sp" },
  });
  const userId = await createUser({
    email: "pintor@exemplo.com",
    password: "senha-certa-123",
    role: "prestador",
    name: "Pintor",
  });
  const prestador = await db.prestador.create({
    data: {
      userId,
      telefone: "5511987654321",
      documento: "52998224725",
      subsegmentos: { create: [{ subsegmentoId: pintura.id }] },
      cidades: { create: [{ cidadeId: cidade.id }] },
    },
  });
  return { pintura, cidade, prestador, userId };
}

/** Login do cliente pelo link mágico (lido da caixa de e-mails de desenvolvimento). */
export async function loginClienteByLink(page: import("@playwright/test").Page, email: string) {
  // O e-mail sai depois da resposta (after()): espera um e-mail NOVO, e não o
  // de um teste anterior para o mesmo endereço (com link que já não vale).
  const anterior = lastEmailTo(email)?.id;
  await page.getByLabel("Seu e-mail").fill(email);
  await page.getByRole("button", { name: "Receber link para entrar" }).click();
  await page.getByRole("status").filter({ hasText: "Pronto!" }).waitFor();
  let link: string | undefined;
  for (let i = 0; i < 100 && !link; i++) {
    const mail = lastEmailTo(email);
    if (mail && mail.id !== anterior) link = firstLink(mail.text);
    else await page.waitForTimeout(100);
  }
  if (!link) throw new Error("Link mágico não chegou.");
  await page.goto(link);
}

/** Cliente com cadastro completo e um pedido aberto de Pintura em São Paulo. */
export async function createClienteComPedido(email = "ana@exemplo.com") {
  const db = e2eDb();
  const pintura = await db.subsegmento.findFirstOrThrow({ where: { nome: "Pintura" } });
  const cidade = await db.cidade.findUniqueOrThrow({ where: { slug: "sao-paulo-sp" } });
  const clienteId = crypto.randomUUID();
  await db.user.create({
    data: {
      id: clienteId,
      email,
      name: "Ana Souza",
      role: "cliente",
      emailVerified: true,
      clientePerfil: { create: { nome: "Ana Souza", telefone: "5511912345678" } },
    },
  });
  const pedido = await db.pedidoOrcamento.create({
    data: {
      clienteId,
      subsegmentoId: pintura.id,
      cidadeId: cidade.id,
      bairro: "Moema",
      descricao: "Pintar a sala e dois quartos, paredes brancas.",
      prazo: "uma_semana",
      historico: { create: { de: null, para: "aberto", autorId: clienteId } },
    },
  });
  return { clienteId, pedidoId: pedido.id };
}
