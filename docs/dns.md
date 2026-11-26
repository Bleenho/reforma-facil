# DNS de reformarapidabrasil.com.br

Domínio `.com.br`, registrado no Registro.br. Endereço do app: **https://reformarapidabrasil.com.br** (o `www.` redireciona sozinho para ele).

Antes de começar, pegue o **IP da VPS** no painel da Hostinger (hPanel → VPS → visão geral, "Endereço IP"). Abaixo ele aparece como `IP_DA_VPS`.

## 1. Onde criar os registros

Escolha um dos dois:

- **Cloudflare (recomendado, igual aos outros projetos):** em cloudflare.com → "Adicionar site" → `reformarapidabrasil.com.br` → plano Free. A Cloudflare mostra 2 nameservers (ex.: `xxx.ns.cloudflare.com`). No Registro.br → domínio → **DNS** → "Alterar servidores DNS" → coloque os 2 da Cloudflare. Leva de minutos a algumas horas para valer.
- **DNS do próprio Registro.br:** no Registro.br → domínio → **DNS** → "Configurar zona DNS" (ou "Editar zona") e crie os registros direto lá.

## 2. Registros do site

| Tipo | Nome | Valor | Observação |
|---|---|---|---|
| A | `@` (o próprio domínio) | `IP_DA_VPS` | Na Cloudflare: nuvem **cinza** ("Somente DNS") |
| A | `www` | `IP_DA_VPS` | Nuvem **cinza** também |
| CAA | `@` | `0 issue "letsencrypt.org"` | Opcional: só o Let's Encrypt emite certificado para o domínio |

> Nuvem cinza (DNS only) no começo, como a spec pede: o Dokploy precisa receber a conexão direto para tirar o certificado do Let's Encrypt. Depois que estiver tudo no ar dá para avaliar ligar o proxy da Cloudflare; aí troque `TRUSTED_IP_HEADER` para `cf-connecting-ip` e use SSL "Full (strict)".

## 3. Registros de e-mail (Resend)

No Resend → **Domains** → "Add domain" → `reformarapidabrasil.com.br` (região: São Paulo, `sa-east-1`, se aparecer). O Resend mostra os registros com os **valores exatos**; copie de lá. Eles têm este formato:

| Tipo | Nome | Valor (exemplo — use o do Resend) | Prioridade |
|---|---|---|---|
| MX | `send` | `feedback-smtp.sa-east-1.amazonses.com` | 10 |
| TXT | `send` | `v=spf1 include:amazonses.com ~all` | — |
| TXT | `resend._domainkey` | `p=MIGfMA0GCS...` (chave longa do Resend) | — |
| TXT | `_dmarc` | `v=DMARC1; p=none;` | — (recomendado) |

Depois de criar, clique em **Verify** no Resend. Quando ficar "Verified":
- crie a chave em Resend → API Keys (permissão "Sending access", só este domínio) → vai em `RESEND_API_KEY` no Dokploy;
- `EMAIL_FROM` = `Reforma Rápida Brasil <nao-responda@reformarapidabrasil.com.br>` (troque o nome se a marca mudar).

## 4. No Dokploy (aplicação reforma-facil)

1. **Domains** → adicione `reformarapidabrasil.com.br` e `www.reformarapidabrasil.com.br`, ambos com:
   - porta do container: **3000**;
   - HTTPS ligado, certificado **Let's Encrypt**.
2. **Environment** → ajuste:
   ```
   APP_URL=https://reformarapidabrasil.com.br
   BETTER_AUTH_URL=https://reformarapidabrasil.com.br
   EMAIL_FROM=Reforma Rápida Brasil <nao-responda@reformarapidabrasil.com.br>
   TRUSTED_IP_HEADER=x-real-ip
   ```
   (as demais variáveis estão em `docs/PROGRESSO.md`).
3. **Deploy** de novo para valer.

## 5. Google (login do cliente)

No Google Cloud Console → APIs e serviços → Credenciais → cliente OAuth "Aplicativo da Web":
- **Origens JavaScript autorizadas:** `https://reformarapidabrasil.com.br`
- **URIs de redirecionamento autorizados:** `https://reformarapidabrasil.com.br/api/auth/callback/google`

Na "Tela de permissão OAuth", em "Domínios autorizados", adicione `reformarapidabrasil.com.br`. Se o Google pedir para provar que o domínio é seu, ele dá um registro **TXT** `google-site-verification=...` para criar no `@`.

## 6. Conferir

- `https://reformarapidabrasil.com.br` abre a página inicial com o cadeado.
- `https://www.reformarapidabrasil.com.br/qualquer-coisa` cai em `https://reformarapidabrasil.com.br/qualquer-coisa`.
- `https://reformarapidabrasil.com.br/api/health` responde `{"status":"ok"}`.
- Pedir um link mágico em "Entrar" chega no e-mail (e não no spam).
- Para ver se o DNS já propagou: https://dnschecker.org (tipo A, `reformarapidabrasil.com.br`).
