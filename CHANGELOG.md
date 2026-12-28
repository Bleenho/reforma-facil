# Changelog

## 0.2.1 — Fluxo de orçamento e negociação, com correções de bugs

### Novo

- **Módulo `src/server/orcamento/orcamentos.ts`**: servidor de gerenciamento do fluxo de orçamento e negociação.
  - `enviarOrcamento()`: prestador envia orçamento com valor, 1 a 5 datas, observação e plano de pagamento.
  - `aceitarOrcamento()`: cliente aceita orçamento escolhendo uma data, fecha o negócio.
  - `contraproposta()`: cliente sugere outro valor, datas ou plano de pagamento.
  - `responderContraproposta()`: prestador aceita (escolhendo data) ou recusa a contraproposta.
  - `recusarOrcamento()`: cliente recusa de vez, pedido volta à fila.
  - `listOrcamentos()` e `expirarVencidos()`: marcação automática de orçamentos vencidos.
  - Validação de datas (hoje a 12 meses), valores (até 100 milhões) e planos de pagamento.
  - Transações atomicamente seguras para fechar negócio e evitar condições de corrida.
  - Suporte a plano de pagamento em múltiplas parcelas (entrada, intermediárias, conclusão).
  - Integração com sistema de avisos para cliente e prestador.

### Correções

- **Home não quebra mais sem configuração:** `suporteWhatsappUrl()` agora é protegida com try/catch na home; sem `SUPORTE_WHATSAPP`, o link de suporte simplesmente não aparece no rodapé, em vez de retornar erro 500
- **Aceite de orçamento usa data consistente:** `fecharNegocio()` agora recebe `now: Date` como argumento e usa essa data para validar a validade do orçamento, em vez de chamar `new Date()` a cada execução; isso evita que a validação falhe nos testes com data fixa assim que o relógio real ultrapassa a validade

### Testes

- Restaurados testes do `SegmentPicker` em page.test.tsx que haviam sido removidos
- Novo teste que valida que a home pública abre sem erro mesmo em um container sem variáveis de ambiente

### Notas

- A marca continua como "De Forma Rápida" (sem mudanças nesta versão)

## 0.2.0 — Base para os objetivos (tarefa 0)

### Entregues

- Código movido para `src/`; scripts `typecheck`, `test`, `test:e2e` (nomes usados pelos hooks)
- Tailwind CSS 4 e shadcn/ui
- Prisma 7 apontando só para o schema `reforma_facil`, cliente com adapter `pg`, seed vazio
- Validação das variáveis de ambiente (zod), envio de e-mail com Resend e fake para testes
- `GET /api/health` (app + banco)
- Vitest + Testing Library, Playwright (celular e computador), banco de teste local `reforma_test`
- CI no GitHub Actions; publicação das imagens do app e de migration no GHCR com aviso ao Dokploy

## 0.1.0 — 2026-11-13

**Base do projeto no ar na VPS**

### Entregues

- App Next.js 16 com React 19 e TypeScript 5.6, usando App Router
- Página inicial "Reforma Fácil — em breve" (mobile-first, sem largura fixa, fonte legível)
- Configuração Next.js com output `standalone` para Docker
- ESLint com flat config (next/core-web-vitals e next/typescript)
- Script `type-check` com `tsc --noEmit`
- Dockerfile multi-stage (deps, builder, runner em node:22-alpine) com usuário não-root, porta 3000
- `.gitignore` cobrindo node_modules/, .next/, out/, *.tsbuildinfo, .env*
- `.dockerignore` excluindo node_modules, .git, .github, .env*, docs e .md
- `.nvmrc` fixando Node 22 (LTS)
- `tsconfig.json` com strict mode, moduleResolution bundler, paths @/*
- HTML com `lang="pt-BR"` e viewport de celular

### Infraestrutura

- Deploy via Dokploy com provider GitHub (branch main, Build Type Dockerfile, deploy automático a cada push)
- Sem workflows no CI ainda
- Sem banco de dados, login ou Prisma

### Remissões

- Não há imagem publicada no GHCR
- Não há webhook de deploy ou secret DOKPLOY_WEBHOOK_URL (será implementado em entrega futura)
