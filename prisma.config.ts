import { config } from "dotenv";
import { defineConfig } from "prisma/config";

// Em desenvolvimento as variáveis ficam em .env.local (padrão do Next.js).
config({ path: [".env.local", ".env"], quiet: true });

export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    // Só o banco local do docker-compose em desenvolvimento e testes.
    url: process.env.DATABASE_URL ?? "",
  },
});
