#!/usr/bin/env node
// PostToolUse: o banco é compartilhado com outros projetos.
// Toda migration SQL e o schema.prisma precisam ficar no schema reforma_facil.
// Exit 2 devolve o motivo ao Claude para ele corrigir na hora.
import { readFileSync, existsSync } from "node:fs";

const ALLOWED = "reforma_facil";

let input = {};
try {
  input = JSON.parse(readFileSync(0, "utf8") || "{}");
} catch {
  process.exit(0);
}

const file = input?.tool_input?.file_path || input?.tool_input?.path || "";
if (!file) process.exit(0);

const norm = file.replace(/\\/g, "/");
const isSql = /\.sql$/i.test(norm);
const isPrisma = /schema\.prisma$/i.test(norm) || /\/prisma\/schema\/.+\.prisma$/i.test(norm);
if (!isSql && !isPrisma) process.exit(0);
if (!existsSync(file)) process.exit(0);

const text = readFileSync(file, "utf8");
const problems = [];

if (isSql) {
  const sql = text
    .replace(/--.*$/gm, "")
    .replace(/\/\*[\s\S]*?\*\//g, "");

  for (const m of sql.matchAll(/\bCREATE\s+SCHEMA\s+(?:IF\s+NOT\s+EXISTS\s+)?"?([\w]+)"?/gi)) {
    if (m[1] !== ALLOWED) problems.push(`CREATE SCHEMA "${m[1]}"`);
  }
  for (const m of sql.matchAll(/\bDROP\s+SCHEMA\b[^;]*/gi)) problems.push(m[0].trim());
  for (const m of sql.matchAll(/\bSET\s+search_path\s*(?:=|TO)\s*([^;]+)/gi)) {
    const schemas = m[1].split(",").map((s) => s.trim().replace(/["']/g, ""));
    if (schemas.some((s) => s && s !== ALLOWED)) problems.push(`SET search_path ${m[1].trim()}`);
  }
  for (const m of sql.matchAll(/(?<![\w"])"?(public|auth|storage|extensions)"?\s*\.\s*"?\w+/gi)) {
    problems.push(`referência a ${m[0].trim()}`);
  }
}

if (isPrisma) {
  const ds = text.match(/datasource\s+\w+\s*\{[\s\S]*?\}/);
  if (ds && !/schemas\s*=\s*\[\s*"reforma_facil"\s*\]/.test(ds[0])) {
    problems.push('datasource sem schemas = ["reforma_facil"]');
  }
  for (const m of text.matchAll(/\b(model|enum)\s+(\w+)\s*\{([\s\S]*?)\n\}/g)) {
    const body = m[3];
    const s = body.match(/@@schema\(\s*"([\w]+)"\s*\)/);
    if (!s) problems.push(`${m[1]} ${m[2]} sem @@schema("reforma_facil")`);
    else if (s[1] !== ALLOWED) problems.push(`${m[1]} ${m[2]} com @@schema("${s[1]}")`);
  }
}

if (problems.length) {
  process.stderr.write(
    `Bloqueado: ${file} sai do schema ${ALLOWED}. O Postgres é compartilhado com outros projetos.\n` +
      problems.map((p) => `- ${p}`).join("\n") +
      `\nCorrija para usar só o schema ${ALLOWED}.\n`
  );
  process.exit(2);
}
process.exit(0);
