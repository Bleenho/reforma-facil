import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { qualify } from "../../scripts/qualificar-migrations.mjs";

const dir = "prisma/migrations";
const migrations = existsSync(dir)
  ? readdirSync(dir, { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => join(dir, d.name, "migration.sql"))
  : [];
const enums = new Set(
  migrations.flatMap((p) =>
    [...readFileSync(p, "utf8").matchAll(/CREATE TYPE "reforma_facil"\."(\w+)"/g)].map((m) => m[1]),
  ),
);

describe("migrations", () => {
  it.each(migrations)("%s usa só nomes qualificados com reforma_facil", (path) => {
    const sql = readFileSync(path, "utf8");
    expect(qualify(sql, enums)).toBe(sql);
    expect(sql).not.toMatch(/"?public"?\s*\./i);
  });
});

describe("qualify", () => {
  it("qualifica tabela, índice, referência e enum", () => {
    const sql = [
      "CREATE TYPE \"Papel\" AS ENUM ('a');",
      'CREATE TABLE "t" (\n    "p" "Papel" NOT NULL,\n    "q" "Papel"[]\n);',
      'CREATE INDEX "i" ON "t"("p");',
      'ALTER TABLE "t" ADD CONSTRAINT "f" FOREIGN KEY ("x") REFERENCES "u"("id");',
    ].join("\n");
    const out = qualify(sql, new Set(["Papel"]));
    expect(out).toContain('CREATE TYPE "reforma_facil"."Papel"');
    expect(out).toContain('CREATE TABLE "reforma_facil"."t"');
    expect(out).toContain('"p" "reforma_facil"."Papel" NOT NULL');
    expect(out).toContain('"q" "reforma_facil"."Papel"[]');
    expect(out).toContain('ON "reforma_facil"."t"("p")');
    expect(out).toContain('REFERENCES "reforma_facil"."u"("id")');
    expect(qualify(out, new Set(["Papel"]))).toBe(out);
  });
});
