# Reforma Rápida Brasil (reforma-facil)

Marketplace de serviços para imóveis: o cliente pede orçamento, um prestador do serviço e da cidade pega o pedido, os dois conversam, pode haver visita técnica, o prestador manda o orçamento, o cliente aceita, faz contraproposta ou recusa, o negócio fecha com data combinada, o serviço é concluído e o cliente avalia. O que construir está em [docs/SPEC.md](docs/SPEC.md); as escolhas feitas no caminho, em [docs/DECISOES.md](docs/DECISOES.md).

## Perfis

| Perfil | Entra com | Área |
|---|---|---|
| Donos (3 sócios) | e-mail e senha (`/entrar`), troca obrigatória no 1º acesso | `/donos`: painel, pedidos, prestadores, segmentos, comentários |
| Prestadores | convite por link (WhatsApp) → cria senha → e-mail e senha | `/prestador`: pedidos abertos, meus pedidos, avaliações, avisos |
| Clientes | Google ou link mágico por e-mail (`/cliente/entrar`), sem senha | `/`: escolher serviço e pedir orçamento; `/cliente`: meus pedidos, avisos |

## Stack

Next.js 16 (App Router, `src/`), React 19, TypeScript, Tailwind CSS 4 + shadcn/ui, Prisma 7 (Postgres, schema `reforma_facil`), Better Auth, Resend (e-mail), Cloudflare R2 (fotos, bucket privado), sharp (fotos regravadas sem metadados), Vitest + Testing Library, Playwright.

## Rodar local

Precisa de Node 20.19+ (recomendado 22, ver `.nvmrc`) e Docker.

```bash
cp .env.example .env.local     # preencha OWNER_EMAIL_1..3 e OWNER_INITIAL_PASSWORD para o seed
docker compose up -d db        # Postgres local na porta 5440 (bancos reforma, reforma_test, reforma_e2e)
npm install                    # também roda prisma generate
npx prisma migrate deploy      # aplica as migrations no banco local
npm run db:seed                # cria os 3 donos e os segmentos iniciais (idempotente)
npm run dev                    # http://127.0.0.1:3000
```

Sem chave do Resend, os e-mails (link mágico, convite, esqueci a senha, avisos) aparecem em **http://127.0.0.1:3000/dev/emails**. Sem R2, as fotos ficam em `.dev-uploads/`. Sem Google, o botão do Google não aparece (use o link mágico).

> Os bancos `reforma_test` e `reforma_e2e` são criados pelo `docker/initdb` só na primeira subida do volume. Se o volume já existia: `docker compose exec db createdb -U reforma reforma_test` (e `reforma_e2e`).

## Comandos

| Comando | O que faz |
|---|---|
| `npm run dev` | Servidor de desenvolvimento (só em 127.0.0.1) |
| `npm run typecheck` | TypeScript |
| `npm run lint` | ESLint |
| `npm run test` | Testes (Vitest): unidade em paralelo + banco (`*.db.test.ts`) um arquivo por vez. Um arquivo: `npx vitest run caminho/do/arquivo.test.ts` |
| `npm run test:e2e` | Testes no navegador (Playwright, porta 3100, celular e computador). Antes, uma vez: `npx playwright install chromium` |
| `npm run build` | Build de produção |
| `npm run db:migrate -- <nome>` | Migration nova, só contra o banco local: cria, qualifica os nomes com `"reforma_facil".` e aplica |
| `npm run db:seed` | Seed (donos + segmentos), idempotente |

Os testes usam só `DATABASE_URL_TEST`/`E2E_DATABASE_URL` (bancos locais) e recusam qualquer banco que não seja local.

## Banco

O Postgres de produção é compartilhado com outros projetos. Tudo deste app fica no schema `reforma_facil`: `schemas = ["reforma_facil"]` no datasource, `@@schema("reforma_facil")` em todo model e enum, e nomes qualificados em toda migration (um teste falha se alguma não estiver). Cada migration tem um `down.sql` para reverter. Um hook do Claude Code barra migration ou model fora desse schema.

## Variáveis de ambiente

Os nomes estão em [.env.example](.env.example), sem valores reais. Em produção, os valores ficam só no Dokploy. A lista do que configurar está em [docs/PROGRESSO.md](docs/PROGRESSO.md).

## Deploy

Domínio: **https://reformarapidabrasil.com.br** (DNS em [docs/dns.md](docs/dns.md)).


O CI (`.github/workflows/ci.yml`) roda typecheck, lint, testes, build, e2e e o build das imagens Docker em todo PR. Depois do CI verde no `main`, `.github/workflows/deploy.yml` publica as imagens no GHCR e avisa o Dokploy. Migrations em produção: imagem `reforma-facil-migrate`, rodada pelo dono. Detalhes em [docs/deploy-dokploy.md](docs/deploy-dokploy.md).

Tarefas diárias (lembrete de avaliação, reenvio de e-mails): `POST /api/jobs/diarios` com `Authorization: Bearer $JOBS_SECRET`, agendado 1x por dia no Dokploy.
