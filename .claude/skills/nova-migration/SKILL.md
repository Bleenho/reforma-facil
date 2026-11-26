---
name: nova-migration
description: Como criar uma migration neste projeto (Prisma, schema reforma_facil, banco compartilhado). Use sempre que uma tarefa mudar o banco.
---
1. Confirme que o `DATABASE_URL` em uso aponta para o Postgres local do `docker-compose.yml` (`npx prisma migrate status` mostra o host). Se apontar para outro host, pare e avise o dono.
2. Procure no `prisma/schema.prisma` se a tabela ou coluna já existe. Reaproveite.
3. Edite o `schema.prisma`: todo model e enum novo com `@@schema("reforma_facil")`; relações com `onDelete` explícito; nada de cascade que apague dado que a spec manda só desativar.
4. Rode `npx prisma format`, `npx prisma validate` e `npm run db:migrate -- <verbo_objeto>` (cria com `--create-only`, roda `scripts/qualificar-migrations.mjs` e aplica). Não use `prisma migrate dev --name` direto: o Prisma gera nomes sem o schema.
5. Abra o SQL gerado em `prisma/migrations/` e confira que tudo é `"reforma_facil".`. O hook `check-schema` bloqueia o que sair disso.
6. Se a spec pedir "aplica e reverte", escreva o SQL de reversão em `prisma/migrations/<pasta>/down.sql` e teste aplicando e revertendo no banco local.
7. Seeds são idempotentes (upsert por chave única) e não reativam o que os donos desativaram.
8. Migration em produção é do dono: liste no PR o comando `npx prisma migrate deploy` e o que conferir depois.
