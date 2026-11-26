# Como desenvolver o Reforma Rápida Brasil com o Claude Code

## O que tem aqui
| Arquivo | Para quê | Tipo |
|---|---|---|
| `docs/SPEC.md` | O que construir, em que ordem e o critério de aceite de cada tarefa | o Claude lê quando precisa |
| `CLAUDE.md` | Comandos e decisões que não estão no código. Curto de propósito | carregado em toda sessão |
| `.claude/rules/*.md` | Regras de banco e de rotas, carregadas só quando mexe nesses arquivos | o Claude decide |
| `.claude/settings.json` | Bloqueios (`.env`, reset do banco, push forçado ou direto no main), confirmação para push, PR e migration em produção, e os hooks | **obrigatório** (o Claude Code aplica) |
| `.claude/hooks/check-schema.mjs` | Barra migration ou model do Prisma fora do schema `reforma_facil` | **obrigatório** |
| `.claude/hooks/stop-checks.mjs` | O Claude só encerra a vez com typecheck, lint e testes passando | **obrigatório** |
| `.claude/agents/spec-reviewer.md` | Revisor só de leitura: o diff cumpre a spec? | revisão independente |
| `.claude/agents/security-reviewer.md` | Revisor só de leitura: acesso, segredos, schema, fotos | revisão independente |
| `.claude/skills/implementar-objetivo` | `/implementar-objetivo 5` faz o objetivo inteiro até o PR | você chama |
| `.claude/skills/nova-migration` | Passo a passo de migration segura | o Claude usa sozinho |
| `docker-compose.yml`, `.env.example`, `.gitignore`, `.worktreeinclude` | Banco local, variáveis, o que não vai para o Git | base |

A ideia, seguindo a recomendação atual da Anthropic: o `CLAUDE.md` só guarda o que o Claude não descobre lendo o código; o que **não pode ter exceção** vira hook ou regra de bloqueio; e os agentes servem para revisão por quem não viu o código ser escrito, não para dividir o trabalho comum.

## Antes da primeira sessão
1. Nesta pasta: `git init`, `git remote add origin https://github.com/Bleenho/reforma-facil.git`, `git pull origin main` e depois `git add . && git commit -m "chore: configuração do Claude Code e spec"` e `git push -u origin main`.
2. No GitHub, proteja o `main` (exigir PR e CI verde).
3. Instale Node 20+, Docker Desktop e o `gh` (logado). O Claude Code no Windows usa o Git Bash para os hooks.
4. Copie `.env.example` para `.env.local` e rode `docker compose up -d db`.

## Ordem das sessões
Uma sessão nova (`/clear`) por objetivo, sempre a partir do `main` atualizado:

1. **Base (tarefa 0):** `Leia docs/SPEC.md. Faça a tarefa 0 da seção "MIT 1.1": Next.js 16 com App Router e TypeScript, Prisma no schema reforma_facil, Vitest, Playwright, ESLint, os scripts do CLAUDE.md, Dockerfile, workflow do GitHub Actions (CI com typecheck, lint, testes e build; publicação no GHCR) e uma página inicial. Seja ambicioso: deixe a base pronta para os 10 objetivos. Abra o PR.`
2. Depois: `/implementar-objetivo 1`, `/implementar-objetivo 2`, … até o 10.
3. Revise e faça o merge de cada PR você mesmo antes de começar o próximo.

## Dicas
- `/effort high` nos objetivos 1, 4, 5 e 6 (login, convite, fotos, corrida no "pegar pedido").
- Se o Claude errar a mesma coisa duas vezes: `/clear` e um prompt novo com o que aprendeu.
- Algo que ele erra sempre e não tem exceção: vira linha no hook ou no `deny`. Preferência: vira linha no `CLAUDE.md`.
- Preferências só suas: `CLAUDE.local.md` (fica fora do Git).
- `/usage` mostra quanto cada agente e skill está gastando.
- Para trabalhar em dois objetivos ao mesmo tempo: `claude -w obj-07`, que roda num worktree separado.
