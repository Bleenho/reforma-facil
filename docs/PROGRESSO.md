# Progresso (branch local `feat/tudo`)

Todos os objetivos numa branch local, com commits de salvamento por objetivo. No fim, tudo vira um commit só (squash). Nada sobe para o GitHub nem para produção no caminho.

| Objetivo | Situação |
|---|---|
| 0 Base | feito (branch `feat/obj-00-base`, já no GitHub, PR não aberto) |
| 1 Donos entram | feito |
| 2 Menu | feito |
| 3 Segmentos | feito |
| 4 Prestadores | feito |
| 5 Cliente pede orçamento | feito |
| 6 Prestador pega pedidos | feito |
| 7 Donos acompanham | feito |
| 8 Orçamento | feito |
| 9 Fechamento | feito |
| 10 Comentários | feito |
| MCP dos donos | feito (branch `feat/obj-11-mcp-donos`) |
| 12 Aplicativo e notificações | feito (branch `feat/pwa-notificacoes`) |

## Para o dono configurar em produção (acumulado)
- `BETTER_AUTH_SECRET` (aleatório, 32+ caracteres) e `BETTER_AUTH_URL` (`https://reformarapidabrasil.com.br`).
- `OWNER_EMAIL_1` e `OWNER_INITIAL_PASSWORD` (10+ caracteres) obrigatórios; `OWNER_EMAIL_2` e `OWNER_EMAIL_3` podem entrar depois (rodar o seed de novo cria só quem falta). Depois rodar a imagem de migration e o seed.
- `RESEND_API_KEY`, `EMAIL_FROM` (domínio verificado no Resend) e `APP_URL`.
- Opcionais: `LOGIN_MAX_ATTEMPTS` (5), `LOGIN_LOCK_MINUTES` (15), `PASSWORD_RESET_MINUTES` (60).
- Google (login do cliente): criar credencial OAuth "Aplicativo da Web" no Google Cloud, redirect URI `https://reformarapidabrasil.com.br/api/auth/callback/google`, publicar a tela de consentimento para usuários externos; variáveis `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.
- Cloudflare R2: bucket **privado** (sem domínio público), token com permissão de leitura e escrita só nesse bucket; variáveis `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`.
- Opcionais: `MAGIC_LINK_MINUTES` (15), `TRUSTED_IP_HEADER` (x-real-ip), `SUPORTE_WHATSAPP` (número do suporte com DDI e DDD, só dígitos, ex.: 5511999999999; sem ele, o botão "Suporte" não aparece).
- Tarefas diárias: `JOBS_SECRET` (aleatório, 32+ caracteres) e um agendamento diário no Dokploy: `curl -fsS -X POST -H "Authorization: Bearer $JOBS_SECRET" https://reformarapidabrasil.com.br/api/jobs/diarios`. Opcionais: `AVALIACAO_LEMBRETE_DIAS` (3), `COMISSAO_PERCENTUAL` (15).
- MCP dos donos: nenhuma variável nova. Depois do deploy, **rodar o Migrate de novo** (cria as tabelas `oauth_*` e `acao_mcp`). `BETTER_AUTH_URL` precisa ser o domínio definitivo (`https://reformarapidabrasil.com.br`): o endereço do MCP é ele + `/api/mcp`. Como conectar: `docs/mcp-donos.md`.
- Aplicativo e notificações: gerar as chaves com `npx web-push generate-vapid-keys` e configurar `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` e `VAPID_SUBJECT` (`mailto:` + e-mail de contato). Sem elas o app funciona, mas sem notificações. Depois do deploy, **rodar o Migrate de novo** (tabela `push_inscricao` e coluna `aviso.push_enviado_em`). Testar num Android e num iPhone: instalar → abrir pelo ícone → Minha conta → Ativar → Enviar notificação de teste.
