#!/usr/bin/env node
// Qualifica com "reforma_facil". os nomes nas migrations geradas pelo Prisma.
// O Prisma omite o schema quando ele é o da conexão (?schema=reforma_facil),
// mas a regra do projeto pede nomes qualificados em toda migration.
// Idempotente: pode rodar várias vezes. Uso: node scripts/qualificar-migrations.mjs
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const S = '"reforma_facil"';
const MIGRATIONS_DIR = "prisma/migrations";

/** Enums declarados em todas as migrations (para qualificar o uso como tipo de coluna). */
function collectEnums(dir) {
  const names = new Set();
  if (!existsSync(dir)) return names;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name, "migration.sql");
    if (!entry.isDirectory() || !existsSync(path)) continue;
    for (const m of readFileSync(path, "utf8").matchAll(
      /CREATE TYPE (?:"reforma_facil"\.)?"(\w+)"/g,
    )) {
      names.add(m[1]);
    }
  }
  return names;
}

export function qualify(sql, enums = new Set()) {
  let out = sql
    // (?!\.) — não mexe no que já está qualificado ("reforma_facil"."x").
    .replace(/(CREATE|ALTER|DROP) TYPE "(\w+)"(?!\.)/g, `$1 TYPE ${S}."$2"`)
    .replace(/(CREATE|ALTER|DROP) TABLE "(\w+)"(?!\.)/g, `$1 TABLE ${S}."$2"`)
    .replace(/(DROP|ALTER) INDEX "(\w+)"(?!\.)/g, `$1 INDEX ${S}."$2"`)
    .replace(/ ON "(\w+)"\(/g, ` ON ${S}."$1"(`)
    .replace(/REFERENCES "(\w+)"\(/g, `REFERENCES ${S}."$1"(`);
  for (const name of enums) {
    // "coluna" "Enum" ... / "Enum"[] / ::"Enum" / TYPE "Enum" USING
    const bare = new RegExp(`(?<=\\s|::|TYPE )"${name}"(?=[\\s,;\\[)])`, "g");
    out = out.replace(bare, `${S}."${name}"`);
  }
  return out;
}

function main() {
  if (!existsSync(MIGRATIONS_DIR)) return;
  const enums = collectEnums(MIGRATIONS_DIR);
  for (const entry of readdirSync(MIGRATIONS_DIR, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    for (const file of ["migration.sql", "down.sql"]) {
      const path = join(MIGRATIONS_DIR, entry.name, file);
      if (!existsSync(path)) continue;
      const before = readFileSync(path, "utf8");
      const after = qualify(before, enums);
      if (after !== before) {
        writeFileSync(path, after);
        console.log(`qualificado: ${path}`);
      }
    }
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
