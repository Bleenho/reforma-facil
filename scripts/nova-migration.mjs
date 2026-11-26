#!/usr/bin/env node
// Cria uma migration nova contra o banco LOCAL, qualifica os nomes com
// "reforma_facil". e só então aplica. Uso: npm run db:migrate -- <nome_da_migration>
import { execSync } from "node:child_process";
import { config } from "dotenv";

config({ path: [".env.local", ".env"], quiet: true });

const name = process.argv[2];
if (!name || !/^[a-z0-9_]+$/.test(name)) {
  console.error("Uso: npm run db:migrate -- <nome_em_snake_case>");
  process.exit(1);
}

const url = process.env.DATABASE_URL ?? "";
if (url) {
  const host = new URL(url).hostname;
  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(host)) {
    console.error(`Migration nova só contra o banco local (recebido host "${host}").`);
    process.exit(1);
  }
}

const run = (cmd) => execSync(cmd, { stdio: "inherit" });
run(`npx prisma migrate dev --create-only --name ${name}`);
run("node scripts/qualificar-migrations.mjs");
run("npx prisma migrate dev");
