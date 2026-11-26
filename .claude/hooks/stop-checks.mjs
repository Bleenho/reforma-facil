#!/usr/bin/env node
// Stop: antes de o Claude encerrar a vez, typecheck, lint e testes unitários
// precisam passar. Só roda quando há mudanças no git e os scripts já existem.
// Exit 2 manda a saída de volta ao Claude e ele continua corrigindo.
import { readFileSync, existsSync } from "node:fs";
import { execSync, spawnSync } from "node:child_process";
import { join } from "node:path";

const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
try { readFileSync(0, "utf8"); } catch {}

const pkgPath = join(root, "package.json");
if (!existsSync(pkgPath) || !existsSync(join(root, "node_modules"))) process.exit(0);

let changed = "";
try {
  changed = execSync("git status --porcelain", { cwd: root, encoding: "utf8" });
} catch {
  process.exit(0);
}
const codeChanged = changed
  .split("\n")
  .map((l) => l.slice(3).trim())
  .filter(Boolean)
  .some((f) => !/^(docs\/|.*\.md$)/i.test(f));
if (!codeChanged) process.exit(0);

let scripts = {};
try { scripts = JSON.parse(readFileSync(pkgPath, "utf8")).scripts || {}; } catch {}

const steps = ["typecheck", "lint", "test"].filter((s) => scripts[s]);
const npm = process.platform === "win32" ? "npm.cmd" : "npm";

for (const step of steps) {
  const r = spawnSync(npm, ["run", "-s", step], {
    cwd: root,
    encoding: "utf8",
    shell: process.platform === "win32",
    env: { ...process.env, CI: "1" },
  });
  if (r.status !== 0) {
    const out = `${r.stdout || ""}\n${r.stderr || ""}`.trim().split("\n").slice(-80).join("\n");
    process.stderr.write(`"npm run ${step}" falhou. Corrija antes de encerrar:\n${out}\n`);
    process.exit(2);
  }
}
process.exit(0);
