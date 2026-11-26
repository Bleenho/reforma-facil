# Deploy (GHCR + Dokploy)

## Como funciona

1. PR mesclado no `main` → workflow **CI** (typecheck, lint, testes, build, e2e).
2. CI verde → workflow **Publicar imagem** publica no GHCR:
   - `ghcr.io/bleenho/reforma-facil:latest` (e a tag com o SHA do commit): o app, porta 3000.
   - `ghcr.io/bleenho/reforma-facil-migrate:latest`: só aplica as migrations (`prisma migrate deploy`).
3. Se o segredo `DOKPLOY_WEBHOOK_URL` existir, o workflow chama o webhook e o Dokploy puxa a imagem nova.

O app não roda migration ao subir. Migration em produção é sempre feita pelo dono.

## O que o dono configura

### GitHub (Settings → Environments → `production`)
- O workflow de publicação usa o Environment `production` (o GitHub cria na primeira execução). Em **Deployment branches and tags**, restrinja a `main`. Opcional: exigir aprovação de um dono antes de publicar.
- Guarde nele o segredo `DOKPLOY_WEBHOOK_URL` (URL do webhook de deploy da aplicação no Dokploy), e não nos segredos gerais do repositório.
- O workflow só publica código do próprio repositório que entrou no `main` por push (PR mesclado); disparo manual só a partir do `main`.

### GitHub (pacotes)
- Depois da primeira publicação, os pacotes `reforma-facil` e `reforma-facil-migrate` aparecem em Packages. Se forem privados, o Dokploy precisa de credencial do GHCR (usuário do GitHub + token com `read:packages`) em Registry.

### Dokploy (aplicação reforma-facil)
- Hoje a aplicação está com provider GitHub (o Dokploy compila o `Dockerfile` a cada push). Para usar o GHCR: trocar o provider para **Docker** com a imagem `ghcr.io/bleenho/reforma-facil:latest` e desligar o deploy automático por push do GitHub, para não compilar duas vezes. Enquanto não trocar, o build pelo `Dockerfile` continua funcionando (o estágio padrão é o app).
- Porta 3000. Domínio `reformarapidabrasil.com.br` (Cloudflare em DNS-only, certificado Let's Encrypt).
- Variáveis de ambiente (nomes no `.env.example`; lista completa em `docs/PROGRESSO.md`): `DATABASE_URL` (Postgres compartilhado, **obrigatoriamente** terminando em `?schema=reforma_facil`; a imagem de migration recusa outra URL) e `APP_URL`, mais Better Auth, donos, Resend, Google, R2, `TRUSTED_IP_HEADER` e `JOBS_SECRET`.
- Healthcheck: só aponte para `/api/health` depois que `DATABASE_URL` estiver configurada; sem banco ela responde 503.

### Aplicar migrations em produção (a partir do objetivo 1)
Rodar uma vez, depois do deploy que trouxe a migration, num serviço/one-off do Dokploy na mesma rede do Postgres:

```bash
docker run --rm -e DATABASE_URL="<url de produção>" ghcr.io/bleenho/reforma-facil-migrate:latest
```

A URL de produção nunca vai para a máquina local nem para o repositório.

### Depois da primeira migration em produção
1. Rodar a imagem de migration (acima).
2. Rodar o seed uma vez (cria os 3 donos e os segmentos), com a mesma imagem:
   `docker run --rm --network <rede do Postgres> -e DATABASE_URL="<url>" -e OWNER_EMAIL_1=... -e OWNER_EMAIL_2=... -e OWNER_EMAIL_3=... -e OWNER_INITIAL_PASSWORD=... ghcr.io/bleenho/reforma-facil-migrate:latest npx prisma db seed`
3. Os três donos entram e trocam a senha no mesmo dia.

### Tarefas diárias
Agendar no Dokploy (Schedules), 1x por dia:

```bash
curl -fsS -X POST -H "Authorization: Bearer $JOBS_SECRET" https://reformarapidabrasil.com.br/api/jobs/diarios
```
