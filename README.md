# De Forma Fácil (reforma-facil)

Marketplace de serviços para imóveis: o cliente pede orçamento, um prestador do subsegmento e da cidade pega o pedido, os dois conversam, fecham o serviço e o cliente avalia. O que construir e em que ordem está em [docs/SPEC.md](docs/SPEC.md).

## Stack

Next.js 16 (App Router, código em `src/`), React 19, TypeScript, Tailwind CSS 4 + shadcn/ui, Prisma 7 (Postgres, schema `reforma_facil`), Vitest + Testing Library, Playwright. Login com Better Auth (a partir do objetivo 1), e-mail pelo Resend, fotos no Cloudflare R2 (bucket privado).

## Rodar local

Precisa de Node 20.19+ (recomendado 22, ver `.nvmrc`) e Docker.

```bash
cp .env.example .env.local     # preencha o que precisar; nunca o banco de produção
docker compose up -d db        # Postgres local com os bancos reforma e reforma_test
npm install                    # também roda prisma generate
npm run dev                    # http://localhost:3000
```

`GET /api/health` responde `{"status":"ok"}` quando o app alcança o banco.

> O banco `reforma_test` é criado pelo `docker/initdb` só na primeira subida do volume. Se o volume já existia, crie à mão: `docker compose exec db createdb -U reforma reforma_test`.

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento |
| `npm run typecheck` | TypeScript (`tsc --noEmit`) |
| `npm run lint` | ESLint |
| `npm run format` | Prettier |
| `npm run test` | Testes (Vitest). Um arquivo: `npx vitest run caminho/do/arquivo.test.ts` |
| `npm run test:e2e` | Testes e2e (Playwright, porta 3100, celular e computador). Antes, uma vez: `npx playwright install chromium` |
| `npm run build` | Build de produção |
| `npx prisma migrate dev --name <nome>` | Migration nova, só contra o banco local |
| `npm run db:seed` | Seed (idempotente) |

Os testes usam só `DATABASE_URL_TEST` (padrão: `reforma_test` local) e recusam qualquer banco que não seja local. Se houver migrations, elas são aplicadas no banco de teste antes dos testes.

## Banco

O Postgres de produção é compartilhado com outros projetos. Tudo deste app fica no schema `reforma_facil`: `schemas = ["reforma_facil"]` no datasource e `@@schema("reforma_facil")` em todo model e enum. Um hook do Claude Code barra migration ou model fora desse schema.

## Variáveis de ambiente

Os nomes estão em [.env.example](.env.example), sem valores reais. Em produção, os valores ficam só no Dokploy.

## Deploy

O CI (`.github/workflows/ci.yml`) roda typecheck, lint, testes, build e e2e em todo PR e no `main`. Depois do CI verde no `main`, `.github/workflows/deploy.yml` publica as imagens no GHCR e avisa o Dokploy. Detalhes e o que o dono configura: [docs/deploy-dokploy.md](docs/deploy-dokploy.md).
