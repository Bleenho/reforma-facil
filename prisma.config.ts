import { config } from "dotenv";
import { defineConfig } from "prisma/config";

// Em desenvolvimento as variáveis ficam em .env.local (padrão do Next.js).
config({ path: [".env.local", ".env"], quiet: true });

const databaseUrl = process.env.DATABASE_URL ?? "";

// O banco é compartilhado: sem ?schema=reforma_facil o Prisma usaria o schema public
// (inclusive a tabela _prisma_migrations, que pode ser de outro projeto).
if (databaseUrl) {
  let schema: string | null = null;
  try {
    schema = new URL(databaseUrl).searchParams.get("schema");
  } catch {
    throw new Error("DATABASE_URL inválida.");
  }
  if (schema !== "reforma_facil") {
    throw new Error("DATABASE_URL precisa terminar com ?schema=reforma_facil.");
  }
}

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Só o banco local do docker-compose em desenvolvimento e testes.
    url: databaseUrl,
  },
});
