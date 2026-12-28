# De Forma Rápida (reforma-facil)

Marketplace de serviços para imóveis. O que construir, em que ordem e com que critério de aceite está em `docs/SPEC.md`. Trabalhe um objetivo por sessão, na ordem da seção 5 da spec.

## Comandos
A tarefa 0 da spec cria estes scripts no `package.json`. Mantenha exatamente estes nomes, porque os hooks dependem deles:
- Instalar: `npm install`
- Rodar local: `npm run dev` (precisa do Postgres local: `docker compose up -d db`, porta 5440). E-mails em desenvolvimento: `/dev/emails`
- Typecheck: `npm run typecheck` (`tsc --noEmit`)
- Lint: `npm run lint`
- Testes: `npm run test` · um arquivo: `npx vitest run caminho/do/arquivo.test.ts`
- E2E: `npm run test:e2e` (Playwright)
- Build: `npm run build`
- Migration nova: `npm run db:migrate -- <nome_em_snake_case>` (só contra o banco local; cria, qualifica os nomes com `"reforma_facil".` e aplica)

## Decisões que não estão no código
- Stack: código em `src/`, Tailwind 4 + shadcn/ui (`npx shadcn add <componente>`), Prisma 7 (`prisma.config.ts`, client gerado em `src/generated/prisma`, use `getPrisma()` de `src/lib/db/prisma.ts`), Vitest 4 e Playwright.
- Login com **Better Auth** (adapter Prisma, tabelas no schema `reforma_facil`, cadastro público por senha desligado).
- E-mail só por `getEmailSender()` (`src/lib/email`); nos testes, `FakeEmailSender`. Variáveis lidas por `getServerEnv()` (`src/lib/env.ts`).
- Testes usam só `DATABASE_URL_TEST` (banco `reforma_test` local), nunca o `DATABASE_URL`.
- Banco Postgres **compartilhado** com outros projetos do dono (Agendota, Fereoli, Maestro). Tudo fica no schema `reforma_facil` (Prisma com `schemas = ["reforma_facil"]` e `@@schema("reforma_facil")` em todo model). Nunca crie nem altere nada em `public` ou em outro schema.
- Em desenvolvimento use só o Postgres do `docker-compose.yml`. O `DATABASE_URL` de produção nunca vai para a máquina local nem para testes.
- Login: donos e prestadores entram com **e-mail e senha** (login único). Clientes entram com **Google, link mágico** (Resend) **ou senha** (a senha é opcional; o cliente pode criá-la ao pedir orçamento ou depois, na conta). A confirmação do e-mail do cliente é separada do login e nunca trava o uso do app. Uma conta Google nunca vira dono nem prestador, e senha de cliente não dá acesso a áreas de dono ou prestador. Textos antigos que falam em Google para donos estão desatualizados.
- Papel e id do usuário vêm sempre da sessão no servidor, nunca do corpo da requisição.
- Fotos ficam no Cloudflare R2 (bucket privado). Só URL assinada curta gerada no servidor, depois de checar o papel. Nunca URL pública.
- O prestador não vê nome, telefone nem e-mail do cliente antes de pegar o pedido.
- Segmentos, subsegmentos e prestadores não são excluídos: desativar/reativar.
- E-mail sempre pelo Resend, com mock nos testes.
- Deploy: imagem no GHCR, publicada pelo Dokploy na VPS que também roda o Maestro. Publicar em produção e rodar migration em produção é feito pelo dono.
- Interface em português, simples, sem jargão, celular primeiro para cliente e prestador.

## Como entregar cada tarefa
- Uma branch por objetivo (`feat/obj-05-cliente-orcamento`), commits pequenos por tarefa, PR no fim.
- Cada tarefa vem com testes. Mostre o comando que rodou e a saída, não só "passou".
- Antes do PR, peça ao agente `spec-reviewer` para comparar o diff com a spec e ao `security-reviewer` para revisar acesso, segredos, schema e fotos.
- Tarefa marcada como DEPLOY ou "tarefa humana": deixe o código pronto e uma lista do que o dono precisa configurar, com os nomes exatos das variáveis.
- Toda variável nova entra no `.env.example`, sem valor real.
