# Reforma Fácil — pedido de desenvolvimento completo

> Gerado em 25/11/2026 a partir do Maestro (projeto `reforma-facil`, git `Bleenho/reforma-facil`): planejamento, manual aprovado do git, propostas do decompositor e do planejador, e as decisões do dono registradas nas conversas de planejamento.
> Contém **todos** os objetivos, MITs, issues e tarefas ativos, com a descrição de cada issue e, para cada tarefa, o que fazer e o critério de aceite. MITs cancelados ficam fora.
> Números: 10 objetivos · 40 MITs ativos · 38 issues · 64 tarefas no Maestro + 7 tarefas propostas pelo decompositor e ainda não aceitas (chat e avisos) + 1 tarefa de base implícita.

---

## 1. O que é o produto

Marketplace de serviços para imóveis. O cliente final pede um orçamento, um prestador do subsegmento e da cidade pega o pedido (só um por pedido), os dois conversam por chat, pode haver visita técnica, o prestador manda orçamento com valor e datas, o cliente aceita, contrapropõe ou recusa, o negócio fecha com data combinada, o serviço é concluído e o cliente comenta e avalia.

O nome comercial pode virar "De Forma Rápida"; o repositório será renomeado depois. Domínio planejado: `deformafacil.agendota.com`.

**Três perfis, cada um com visão separada:**
- **Donos (sócios):** Pablo e mais dois. Veem tudo, cadastram segmentos, perguntas, prestadores e moderam comentários.
- **Prestadores de serviço (funcionários):** cadastrados pelos donos, entram por convite.
- **Clientes finais:** pedem e aprovam orçamentos e acompanham o serviço.

**Segmentos iniciais (seed):**
- **Reforma (14):** pintura; alvenaria (pedreiro, muro, construção); demolição; telhado; elétrica; hidráulica; gesso e drywall; pisos e revestimentos; marcenaria (armários); serralheria (portão, grade); vidraçaria; impermeabilização; instalação de ar-condicionado; fechadura eletrônica. Os itens entre parênteses são descrição/palavras-chave, não subsegmentos separados.
- **Limpeza (2):** pós-obra; normal.
- **Frete** e **Guincho:** sem subsegmentos.

**Modelo de negócio (informativo):** a empresa fica com 15% do que os prestadores fecharem; a comissão deve ser configurável pelos donos; forma de pagamento ainda a definir. Não há objetivo nem issue para isso ainda (ver seção 6).

---

## 2. Tecnologia e ambiente

- **Stack:** Next.js ^16 (App Router), React ^19, TypeScript ^5.6, npm. Prisma para o banco.
- **Banco:** Postgres **compartilhado** com Agendota, Fereoli e Maestro. Tudo no schema próprio **`reforma_facil`**.
- **Deploy:** mesma VPS do Maestro, via **Dokploy**, imagem no **GHCR**, Dockerfile e workflow iguais aos outros projetos. Porta 3000; Cloudflare primeiro em DNS-only, certificado Let's Encrypt.
- **Fotos:** Cloudflare **R2, bucket privado**.
- **E-mail:** **Resend** (esqueci a senha, link mágico, avisos).
- **Estado atual do repositório:** só um `package.json` de Next.js. Não existem `app/`, `pages/`, `tsconfig.json`, lint nem testes; `npm run build` falha hoje ("Couldn't find any pages or app directory"). Ainda não há `package-lock.json`.
- **Celular primeiro** para cliente e prestador; donos também usam no computador. Telas simples, sem jargão, em português.

---

## 3. Regras que não podem quebrar

1. **Schema `reforma_facil`:** toda migration e query restrita a esse schema, com nomes qualificados. Nada em `public` nem em schemas de outros projetos.
2. **Segredos:** banco, Google, R2, Resend e senhas iniciais dos donos só em variáveis de ambiente no Dokploy. Nada no repositório. `.env.example` com os nomes.
3. **VPS compartilhada:** o deploy não pode afetar o Maestro nem outros serviços.
4. **Fotos são dado pessoal** (casa, endereço). Nunca URL pública. Servir por rota que checa o papel ou por URL assinada curta gerada no servidor. Cliente vê as do próprio pedido, prestador só as dos pedidos que lhe cabem, donos veem tudo.
5. **Contato do cliente** (nome, telefone, e-mail) não aparece para o prestador antes de ele pegar o pedido.
6. **Checagem de perfil sempre no servidor.** Papel e id do usuário vêm da sessão, nunca do corpo da requisição.
7. **Senhas e tokens só com hash** (argon2/bcrypt para senhas; hash para tokens de convite, link mágico, redefinição e comentário).
8. **Sem exclusão definitiva** de segmentos, subsegmentos e prestadores: desativar/reativar.
9. Cookie de sessão `httpOnly`, `secure` em produção, `SameSite`, com expiração.
10. Texto de usuário (chat, comentários, respostas) renderizado como texto puro, escapado.

---

## 4. Decisões de login (valem sobre qualquer texto antigo)

| Perfil | Como entra |
|---|---|
| **Donos** | **E-mail e senha** (decidido em 19/11; antes era Google). Criados por seed a partir de variáveis de ambiente, com troca de senha obrigatória no primeiro acesso. |
| **Prestadores** | Convite por link (WhatsApp, válido 1 dia, uso único). No convite criam a senha e depois entram com **e-mail e senha**. Sem cadastro aberto. |
| **Clientes** | **Google** ou **link mágico** por e-mail (Resend). No primeiro acesso informam nome e telefone. Não usam senha. |

- Google vale **só para clientes**; uma conta Google nunca vira dono nem prestador.
- Login único de e-mail e senha para donos e prestadores, com as mesmas regras de sessão e limite de tentativas.
- "Esqueci a senha" é um fluxo único para quem tem senha (donos e prestadores).

> A descrição e o critério de sucesso do objetivo "Donos entram no app", e o manual do git, ainda falam em "login com Google restrito aos três donos". **Vale a tabela acima.** Registrar a mudança no PR.

---

## 5. Ordem de entrega e o trabalho completo

Ordem dos objetivos no Maestro (e a de entrega): 1 Donos entram → 2 Menu → 3 Segmentos → 4 Prestadores → 5 Cliente solicita orçamento → 6 Prestador vê e pega pedidos → 7 Donos acompanham os pedidos → 8 Orçamento → 9 Fechamento → 10 Comentários.

- O dono decidiu que **"Donos acompanham os pedidos" vem logo depois da fila do prestador** ("os donos acompanham sempre"), inclusive vendo pedidos recém-abertos que ninguém pegou.
- O planejador do Maestro sugeriu, dentro do objetivo 5, **login do cliente primeiro**, depois tela principal, depois formulário; e dentro do objetivo 6, **status do pedido primeiro**, depois fila, detalhe, pegar, chat, avisos, soltar e cancelar.
- "Entrega" de cada tarefa: **MERGE** (termina no merge) ou **DEPLOY** (precisa ir a produção). "Tamanho": P (pequena) ou M (média).

---

### OBJETIVO 1 — Donos entram no app

**Descrição:** Primeiro passo do Reforma Fácil: base do projeto (Next.js, Prisma no schema reforma_facil, deploy na VPS) e login restrito aos três donos. Cadastro de prestadores e orçamento vêm depois.
**Sucesso:** Pablo e os dois sócios entram no app em produção na VPS; qualquer outra conta é barrada. *(O texto no Maestro diz "com a conta Google": substituído por e-mail e senha.)*

#### MIT 1.1 — Base do projeto no ar na VPS
Sem a base rodando em produção na VPS não dá para construir o login nem o resto. Inclui Next.js, Prisma no schema reforma_facil, Dockerfile e workflow de deploy igual aos outros projetos (GHCR + Dokploy).

> **Tarefa 0 — base (implícita; o dono optou por não criar issue para ela, mas tudo depende dela):** criar `app/`, `tsconfig.json`, Prisma apontando para o schema `reforma_facil`, lint, framework de testes (ex.: Vitest + Testing Library; Playwright para e2e), Dockerfile, workflow do GitHub Actions (build → GHCR → Dokploy), `.env.example`, README e uma página inicial no ar. `npm run build`, lint e testes verdes. O primeiro deploy em produção ainda não tinha subido; o dono vai investigar o Dokploy.

##### Issue 1.1.a — Login dos donos
> Objetivo: os donos entram no app.
> Os donos (Pablo e mais dois sócios) fazem login com usuário (e-mail) e senha. Depois do login, vão para a área dos donos.
> Criação dos donos:
> - Os e-mails dos três donos e a senha inicial ficam em variáveis de ambiente (configuradas no Dokploy), nunca no código nem no Git.
> - A migration/seed cria os três donos com a senha guardada com hash (ex.: bcrypt/argon2).
> - No primeiro acesso, a troca de senha é obrigatória.
>
> Também nesta issue: logout; páginas internas bloqueadas para quem não fez login (redireciona para o login); limite de tentativas de login erradas (bloqueio temporário).
> Fora desta issue: "Esqueci a senha" (issue separada).
> Técnico: Postgres compartilhado, schema próprio reforma_facil, com migrations para a tabela de usuários.

1. **Migration da tabela de usuários e seed dos três donos** (MERGE, M)
   - **Fazer:** migration só em `reforma_facil` com a tabela de usuários: id, e-mail único, hash da senha, flag `must_change_password` (padrão true), contador de tentativas falhas e `bloqueado_ate`, timestamps. Seed idempotente que lê os três e-mails e a senha inicial de variáveis (ex.: `OWNER_EMAIL_1..3`, `OWNER_INITIAL_PASSWORD`), grava a senha com hash (argon2 ou bcrypt) e marca troca obrigatória. Falha com mensagem clara se faltar variável. Documentar as variáveis no README sem valores reais.
   - **Aceite:** migration roda em banco limpo e cria a tabela só em reforma_facil; rodar o seed duas vezes não duplica donos; três usuários com senha em hash (nenhuma em texto puro); e-mails e senha não aparecem no código nem no Git (só nomes de variáveis); seed falha com erro claro se variável ausente; teste cobre seed e idempotência.
2. **Login, sessão, logout e proteção das páginas internas** (MERGE, M)
   - **Fazer:** tela de login (e-mail e senha) e API conferindo o hash. Sessão segura (cookie httpOnly, secure, sameSite, com expiração). Logout que invalida a sessão. Middleware que redireciona para o login quem não está autenticado; área dos donos como destino pós-login. Erro genérico (não revela se o e-mail existe).
   - **Aceite:** login válido leva à área dos donos; credenciais inválidas mostram erro genérico; página interna sem login redireciona; logout encerra a sessão e a página volta a ser bloqueada; cookie httpOnly e secure em produção; testes cobrem login, logout e rota protegida.
3. **Troca de senha obrigatória no primeiro acesso** (MERGE, P)
   - **Fazer:** com `must_change_password` ligado, redirecionar para a troca e bloquear as demais páginas internas até trocar. Nova senha com regra mínima (ex.: 10+ caracteres), diferente da inicial, em hash; exige a senha atual; limpa a flag.
   - **Aceite:** dono no primeiro acesso é forçado à troca e não acessa a área por URL direta; após trocar, a flag é limpa e o acesso liberado; senha igual à inicial ou fraca é rejeitada; nova senha em hash; testes cobrem o fluxo.
4. **Limite de tentativas de login erradas (bloqueio temporário)** (MERGE, P)
   - **Fazer:** contar falhas por e-mail (e por IP, se viável). Após N falhas seguidas (ex.: 5), bloquear por tempo definido (ex.: 15 min), mesmo com senha correta. Zerar no sucesso. Valores por variável de ambiente. Resposta não revela se o e-mail existe.
   - **Aceite:** após N falhas o login é recusado durante o bloqueio, inclusive com senha correta; depois do prazo volta; sucesso zera o contador; mensagem igual para e-mail existente e inexistente; testes cobrem bloqueio e liberação.
5. **Configurar variáveis dos donos no Dokploy e rodar migration/seed** (DEPLOY, P — tarefa humana + conferência)
   - **Fazer:** no Dokploy, configurar e-mails dos três donos e a senha inicial (combinados com os sócios, fora do Git). Rodar migration e seed em produção e validar o login real de cada dono, incluindo a troca obrigatória.
   - **Aceite:** variáveis no Dokploy e fora do repositório; migration e seed aplicados em produção no schema reforma_facil; os três donos entram, são forçados a trocar a senha e chegam à área dos donos; logout funciona em produção.

##### Issue 1.1.b — Esqueci a senha (genérico)
> Fluxo genérico de "Esqueci a senha" para qualquer usuário que entra com e-mail e senha: donos e prestadores (o cliente final entra com Google ou link no e-mail, sem senha). O usuário recebe por e-mail um link temporário para criar uma nova senha. Um único fluxo, sem duplicar por perfil. Depende da issue "Login dos donos".
> Serviço de envio de e-mail: Resend (chave da API em variável de ambiente, nunca no Git).

*(As tarefas foram geradas quando a issue era só para donos; aplicar a todos os usuários com senha.)*

1. **Tabela e serviço de tokens de redefinição de senha** (MERGE, M)
   - **Fazer:** migration em `reforma_facil` para tokens: só o hash do token, o usuário, a expiração e se já foi usado. Serviço que gera token aleatório seguro, valida (existe, não expirou, não usado) e invalida após o uso.
   - **Aceite:** migration aplica e reverte só no schema; token guardado só como hash; testes para token válido, expirado, usado e inexistente; expira em tempo curto e configurável (ex.: 1 hora); uso único.
2. **Endpoint de solicitação de link de redefinição por e-mail** (MERGE, M)
   - **Fazer:** tela "Esqueci a senha" e endpoint que recebe o e-mail. Se existir, gera o token e envia o link pelo serviço de e-mail (interface com mock nos testes). Resposta sempre igual. Limite por IP e por e-mail.
   - **Aceite:** resposta idêntica para e-mail existente e inexistente; e-mail enviado só quando o usuário existe, com link e token; limite aplicado e testado; token não aparece em logs; testes passam.
3. **Tela e endpoint de criação da nova senha** (MERGE, M)
   - **Fazer:** página aberta pelo link e endpoint que valida o token e grava a nova senha com o mesmo hash e regras do login. Ao concluir, invalida o token e as sessões ativas desse usuário. Mensagem clara para link inválido ou expirado.
   - **Aceite:** token válido troca a senha e só a nova funciona; expirado, usado ou inválido é rejeitado com mensagem; token não reutilizável; sessões anteriores invalidadas; política de senha do login; testes passam.
4. **Configurar envio de e-mail em produção e validar o fluxo** (DEPLOY, P — tarefa humana + conferência)
   - **Fazer:** configurar em produção remetente, credenciais do Resend e a URL pública do link. Depois de publicar, um dono executa o fluxo completo.
   - **Aceite:** em produção o e-mail chega com link que funciona; a nova senha permite o login; o link só funciona uma vez; nenhum segredo no repositório.

---

### OBJETIVO 2 — Menu genérico

**Descrição:** Criar um menu genérico (abre e fecha, navega entre telas), reaproveitável pelos três perfis: donos, prestadores e clientes, cada um com seus itens. Primeiro uso: área dos donos depois do login. Fora do escopo: cadastro de funcionários/prestadores.
**Sucesso:** Dono logado vê o menu, que abre, fecha e navega; os itens vêm de configuração por perfil, sem duplicar o componente.

#### MIT 2.1 — Menu genérico pronto
Componente único de menu (abre e fecha, navega), com itens configurados por perfil, reaproveitado por donos, prestadores e clientes.

##### Issue 2.1.a — Componente de menu genérico
> Criar um componente de menu genérico: abre e fecha, navega entre telas, destaca a tela atual. Os itens vêm de uma configuração por perfil (dono, prestador, cliente), sem duplicar o componente. No computador, menu lateral; no celular, barra inferior ou menu recolhível. Nesta issue, só a configuração dos donos precisa ter itens reais.

1. **Criar tipos e configuração de menu por perfil (dono com itens reais)** (MERGE, P)
   - **Fazer:** tipo de item (rótulo, rota, ícone opcional) e mapa de configuração por perfil (dono, prestador, cliente). Só o dono com itens reais (início, prestadores, segmentos, pedidos etc., conforme as telas planejadas); prestador e cliente vazios ou com exemplos marcados. Função que devolve os itens a partir do perfil.
   - **Aceite:** um único módulo com as chaves dono, prestador e cliente; dono com itens reais (rota e rótulo); teste unitário confirma itens certos por perfil e lista vazia para perfil desconhecido; lint e build passam.
2. **Componente de menu genérico: abrir/fechar, navegar e destacar tela atual** (MERGE, M)
   - **Fazer:** componente React único que recebe os itens, navega com o roteador do Next.js e destaca a rota atual. Abre e fecha (estado controlado). Acessibilidade: `nav` com rótulo, `aria-current` no ativo, `aria-expanded` no botão, teclado e Esc fecha.
   - **Aceite:** itens renderizados; item da rota atual com `aria-current=page` e destaque; botão abre e fecha; clique navega; Esc fecha; o mesmo componente renderiza com perfis diferentes; lint e build passam.
3. **Layout responsivo: menu lateral no computador e barra inferior/recolhível no celular** (MERGE, M)
   - **Fazer:** aplicar o componente no layout das áreas logadas, com o perfil do dono. Desktop: lateral fixo. Celular: barra inferior ou recolhível, mesmo componente e configuração. Página de exemplo do dono para validar navegação e destaque.
   - **Aceite:** desktop lateral; celular barra inferior ou recolhível, sem duplicar componente nem configuração; navegar entre ao menos duas telas destaca a atual nos dois modos; verificado por teste ou captura em duas larguras; build passa.

#### MIT 2.2 — Área dos donos com o menu
Tela inicial dos donos após o login, já usando o menu genérico com os itens dos donos.

##### Issue 2.2.a — Tela inicial dos donos usando o menu
> Depois do login, o dono chega à tela inicial da área dos donos, que já usa o componente de menu genérico com os itens dos donos. Só acessível para usuários com perfil dono. Depende das issues "Login dos donos" e "Componente de menu genérico". Fora do escopo: cadastro de funcionários/prestadores.

1. **Tela inicial da área dos donos com o menu genérico** (MERGE, M)
   - **Fazer:** rota da tela inicial (ex.: `/donos`) usando o menu com os itens dos donos. Depois do login de dono, cai nela. Sem sessão → login; outro perfil → acesso negado. Checagem no servidor (middleware ou layout), não só escondendo o menu.
   - **Aceite:** (1) dono vê a tela com o menu; (2) sem login redireciona; (3) prestador ou cliente é negado (403 ou redirecionamento) no servidor; (4) após o login de dono cai nessa tela; (5) testes cobrem os três casos de acesso e o menu; (6) build e lint passam.

---

### OBJETIVO 3 — Segmentos e subsegmentos

**Descrição:** Tela no menu dos donos para cadastrar, editar, listar e desativar segmentos e seus subsegmentos (CRUD). Base para o cadastro de prestadores, que escolhem em quais subsegmentos atuam. Segmentos iniciais já devem existir via seed (lista da seção 1).
**Sucesso:** Dono cadastra, edita e desativa segmentos e subsegmentos pela tela, e os quatro segmentos iniciais já existem.

#### MIT 3.1 — Segmentos no banco
Tabelas de segmentos e subsegmentos (subsegmento pertence a um segmento, com campo ativo para desativar em vez de excluir) no schema reforma_facil, com seed dos iniciais.

##### Issue 3.1.a — Tabelas e seed de segmentos e subsegmentos
> Migration no schema reforma_facil com as tabelas de segmentos e subsegmentos (subsegmento pertence a um segmento; campo ativo para desativar em vez de excluir; nome único por segmento; ordem de exibição). Seed idempotente com os iniciais (lista da seção 1).

1. **Migration das tabelas de segmentos e subsegmentos no schema reforma_facil** (MERGE, M)
   - **Fazer:** tabelas `segmento` (id, nome único, ativo padrão true, ordem) e `subsegmento` (id, segmento_id FK, nome, ativo padrão true, ordem; único em segmento_id + nome). Sem cascade destrutivo. Opcional: coluna de descrição/palavras-chave.
   - **Aceite:** roda do zero e é reversível/reaplicável; tudo em reforma_facil, nada em public; FK subsegmento→segmento; duplicado no mesmo segmento falha, mesmo nome em outro passa; ativo e ordem com defaults; verificado contra Postgres.
2. **Seed idempotente de segmentos e subsegmentos iniciais** (MERGE, P)
   - **Fazer:** upsert por chave única (nome do segmento; segmento_id + nome). Parênteses são descrição, não subsegmento. Não reativar nem sobrescrever o que os donos desativaram ou reordenaram.
   - **Aceite:** duas execuções → mesmas contagens (4 segmentos; 14 em Reforma, 2 em Limpeza, 0 em Frete e Guincho), sem duplicata; registro com ativo=false continua inativo; teste de idempotência; nada fora de reforma_facil.
3. **Aplicar migration e seed em produção e conferir** (DEPLOY, P)
   - **Aceite:** em produção, tabelas em reforma_facil com 4 segmentos e 16 subsegmentos; nada de outros projetos alterado; reexecutar não duplica.

#### MIT 3.2 — Tela de segmentos
Tela no menu dos donos para listar, criar, editar e desativar segmentos e subsegmentos (sem exclusão definitiva).

##### Issue 3.2.a — Tela de segmentos e subsegmentos dos donos
> Tela no menu dos donos (item no menu genérico) para listar segmentos com seus subsegmentos, criar, editar e desativar/reativar ambos. Sem exclusão definitiva. Só perfil dono acessa (checado no servidor). Depende de "Tabelas e seed de segmentos e subsegmentos", "Login dos donos" e "Componente de menu genérico".

1. **API de segmentos e subsegmentos (listar, criar, editar, ativar/desativar) só para donos** (MERGE, M)
   - **Fazer:** route handlers/server actions: listar (ativos e inativos), criar, editar, desativar/reativar. Sem DELETE. Sessão e perfil dono no servidor. Validar nome obrigatório e sem duplicado no segmento. Definir e documentar o que acontece com os subsegmentos ao desativar um segmento.
   - **Aceite:** (1) 401 sem sessão e 403 para não dono em todas as operações; (2) dono lista, cria, edita, desativa e reativa; (3) sem exclusão definitiva; (4) nome vazio ou duplicado rejeitado; (5) só schema reforma_facil.
2. **Tela de segmentos e subsegmentos no menu dos donos** (MERGE, M)
   - **Fazer:** página com item no menu; lista segmentos com subsegmentos; criar, editar, desativar/reativar por formulário ou modal; inativos com marca visual; sem excluir; bloqueio no servidor para não dono; estados de carregando, vazio e erro.
   - **Aceite:** (1) item só para donos; (2) URL direta bloqueada no servidor; (3) CRUD completo refletido na lista; (4) sem exclusão; (5) build e lint passam.
3. **Perguntas personalizadas por subsegmento na tela dos donos** (MERGE)
   - **Fazer (texto do Maestro):** "Os donos cadastram, editam e ordenam as perguntas de cada subsegmento (ex.: pintura → tamanho da parede, cor). Essas perguntas aparecem para o cliente final no pedido de orçamento, junto dos campos fixos: segmento, subsegmento, cidade e bairro, descrição, fotos e prazo desejado."
   - **Detalhe técnico necessário:** tabela de perguntas em `reforma_facil` (subsegmento_id, texto, tipo de resposta, obrigatória, ordem, ativa), API só para donos e a parte na tela de segmentos. O formulário do objetivo 5 depende dela (FK `pergunta_id`).
   - **Aceite:** *não preenchido no Maestro.* Proposta: dono cria, edita, ordena e desativa perguntas por subsegmento; sem exclusão definitiva; 401/403 para não dono; só schema reforma_facil; testes. (Na conversa de planejamento foi sugerido quebrar em três: tabela, API e tela.)

---

### OBJETIVO 4 — Prestadores de serviço

**Descrição:** Donos cadastram prestadores (nome, telefone, documento e subsegmentos em que atuam), enviam convite por link (via WhatsApp) para o prestador criar o acesso, e o prestador entra na própria área com o menu genérico. Depende dos objetivos de login, menu genérico e segmentos.
**Sucesso:** Dono cadastra um prestador com subsegmentos, envia o convite, e o prestador cria o acesso e entra na área dele.

#### MIT 4.1 — Cadastro do prestador pelo dono
Tela dos donos para cadastrar, editar, listar e desativar prestadores (nome, telefone, documento) e escolher os subsegmentos em que cada um atua.

##### Issue 4.1.a — Cadastro de prestadores pelos donos
> Tabela de prestadores no schema reforma_facil (nome, e-mail, telefone/WhatsApp, documento, ativo) ligada aos subsegmentos em que atua (muitos para muitos, só subsegmentos ativos). Tela no menu dos donos para listar, cadastrar, editar e desativar prestadores (sem exclusão definitiva) e escolher os subsegmentos. Só perfil dono acessa, checado no servidor. Depende de login dos donos, menu genérico e segmentos.

1. **Migration: tabelas de prestadores e vínculo com subsegmentos** (DEPLOY, P)
   - **Fazer:** `prestadores` (id, nome, e-mail, telefone/WhatsApp, documento, ativo padrão true, timestamps) e `prestador_subsegmentos` (PK composta, FKs). Sem exclusão definitiva.
   - **Aceite:** aplica e reverte em banco limpo, só em reforma_facil com nomes qualificados; FKs e unicidade do par; nada fora do schema alterado.
2. **API/servidor: CRUD de prestadores restrito ao perfil dono** (MERGE, M)
   - **Fazer:** listar, criar, editar, desativar/reativar gravando os subsegmentos. Validar nome obrigatório, e-mail válido, telefone e documento; só subsegmentos ativos. Sem DELETE. 401/403.
   - **Aceite:** testes de criar, editar, listar, desativar e reativar; rejeita subsegmento inativo ou inexistente; 401 sem login e 403 para não dono em tudo; sem DELETE; CI verde.
3. **Tela de prestadores no menu dos donos** (MERGE, M)
   - **Fazer:** item "Prestadores" no menu (só dono). Lista com ativo/inativo; cadastro e edição com seleção múltipla de subsegmentos ativos agrupados por segmento; desativar/reativar com confirmação. Rota bloqueada no servidor.
   - **Aceite:** dono faz tudo pela tela; sem botão de excluir; não dono não vê o menu e é bloqueado na URL; erros de validação no formulário; teste do fluxo principal.
4. **Cidades atendidas no cadastro do prestador** (MERGE)
   - **Fazer (texto do Maestro):** "No cadastro do prestador pelos donos, incluir as cidades (e opcionalmente bairros) que ele atende. Migration restrita ao schema reforma_facil com a tabela de vínculo prestador ↔ cidade. Tela dos donos permite adicionar e remover cidades. A fila de pedidos usa esse vínculo para filtrar por cidade."
   - **Aceite:** dono cadastra e edita as cidades do prestador; prestador sem cidade não vê pedidos na fila; migration só no schema reforma_facil; testes passam.

#### MIT 4.2 — Convite do prestador
O dono gera um link de convite único e temporário e envia por WhatsApp; o prestador abre o link e cria o próprio acesso.

##### Issue 4.2.a — Convite do prestador por link
> Depois de cadastrar o prestador, o dono gera um link de convite único, válido por 1 dia e de uso único (token guardado só como hash). Botão para compartilhar pelo WhatsApp (link wa.me com o telefone do prestador) e para copiar o link. O prestador abre o link e cria a senha; o login dele é com e-mail e senha. Dono pode gerar novo convite se expirar. Depende de "Cadastro de prestadores pelos donos".

1. **Geração e validação de convite (token com hash, 1 dia, uso único)** (MERGE, M)
   - **Fazer:** tabela de convites (prestador, hash do token, expiração 1 dia, usado_em, criado_por). Token forte; só o hash é guardado; o token em claro só aparece na resposta da geração. Novo convite invalida os pendentes do mesmo prestador. Validação (existe, não expirou, não usado). Endpoint protegido para donos.
   - **Aceite:** token em claro nunca gravado; expira em 1 dia; segundo uso recusado; expirado recusado e dono gera outro; novo invalida o anterior; só donos geram; migration só em reforma_facil.
2. **Página do convite: prestador cria a senha e passa a logar com e-mail e senha** (MERGE, M)
   - **Fazer:** página pública `/convite/[token]` que valida e mostra mensagem clara (inválido/expirado/usado); prestador define senha (regras mínimas e confirmação); grava hash, marca o convite como usado de forma atômica e ativa o acesso.
   - **Aceite:** convite válido → cria senha e entra com e-mail e senha; reabrir mostra "convite usado"; expirado ou inválido dá erro sem detalhes; duas submissões simultâneas não criam duas senhas; senha nunca em texto puro; testes.
3. **Tela do dono: gerar, copiar e compartilhar convite pelo WhatsApp** (MERGE, P)
   - **Fazer:** na tela do prestador, botão gerar convite, exibir o link, copiar, e WhatsApp abrindo `wa.me` com o telefone normalizado (DDI 55, só dígitos) e mensagem com o link. Mostrar estado (pendente, expirado, usado) e permitir novo quando expirar.
   - **Aceite:** copiar funciona; WhatsApp abre `wa.me/<telefone normalizado>?text=<mensagem com link codificada>`; expirado mostra "gerar novo"; o link só aparece logo após a geração; testes da normalização e da URL.

#### MIT 4.3 — Área do prestador
Login do prestador e tela inicial dele com o menu genérico (itens do prestador), pensada para celular.

##### Issue 4.3.a — Login e tela inicial do prestador
> O prestador faz login com e-mail e senha (mesmo login único, mesmas regras de sessão e limite de tentativas) e é levado à tela inicial do prestador, com o menu genérico e os itens do prestador, pensada para celular. Só perfil prestador ativo acessa, checado no servidor; prestador desativado não entra. Depende de "Convite do prestador por link" e "Componente de menu genérico".

1. **Login do prestador com checagem de perfil ativo no servidor** (MERGE, M)
   - **Fazer:** reaproveitar o login único, sessão e limite de tentativas. Após autenticar, checar no servidor perfil prestador ativo; desativado ou sem perfil não entra (mensagem genérica). Ativo vai para a tela inicial. Rotas protegidas no servidor.
   - **Aceite:** (1) ativo loga e vai para a tela inicial; (2) desativado não loga nem acessa rotas, mesmo com sessão antiga; (3) dono ou cliente não acessa rotas do prestador; (4) limite de tentativas e regras de sessão valem; (5) checagem no servidor.
2. **Tela inicial do prestador com menu genérico, para celular** (MERGE, P)
   - **Fazer:** tela protegida pela checagem de prestador ativo, com o menu genérico e os itens do prestador; mobile-first e funcional em telas maiores.
   - **Aceite:** abre para prestador ativo com o menu do prestador; utilizável em ~360px sem rolagem horizontal; sem sessão ou sem perfil ativo bloqueado no servidor; testes de renderização e acesso.

---

### OBJETIVO 5 — Cliente final solicita orçamento

**Descrição:** O cliente final consegue solicitar um orçamento de serviço pelo app.
**Ordem sugerida pelo planejador:** login do cliente → tela principal → formulário.

#### MIT 5.1 — Login do cliente final *(fazer primeiro)*
O cliente final precisa de conta e login para solicitar e acompanhar orçamentos.

##### Issue — Cadastro e login do cliente final
> Cliente entra com Google ou com link mágico por e-mail (Resend). Cria o perfil cliente no primeiro acesso, com nome e telefone. Sessão protegida e checagem de perfil no servidor.

1. **Modelo de dados do perfil cliente no schema reforma_facil** (MERGE, P)
   - **Fazer:** tabela do perfil cliente ligada ao usuário/conta (nome, telefone, e-mail, datas); único por usuário; papel distinto de dono e prestador; reaproveitar a estrutura de usuários/papéis existente.
   - **Aceite:** aplica e reverte sem tocar fora de reforma_facil; nome e telefone obrigatórios; no máximo um perfil cliente por usuário; teste no CI.
2. **Sessão protegida e checagem de perfil no servidor** (MERGE, M)
   - **Fazer (versão corrigida no Maestro):** sessão segura (cookie httpOnly, secure, SameSite) e guard no servidor (middleware, rotas e server actions) que exige sessão e verifica o papel cliente. O papel nunca vem do navegador. Donos e prestadores entram só com e-mail e senha (nunca Google) e esse fluxo não pode ser afetado. Cliente não acessa telas de dono nem de prestador, e vice-versa.
   - **Aceite:** sem sessão em rota protegida → redirecionamento/401; papel diferente de cliente → 403 em rota de cliente; cliente → 403 em rota de dono/prestador; testes da checagem no servidor; teste de regressão do login por e-mail e senha de donos e prestadores.
3. **Login do cliente com Google** (MERGE, M)
   - **Fazer (versão corrigida):** OAuth Google só para clientes; conta Google nunca ganha papel de dono ou prestador. Sem perfil cliente → cadastro inicial. Credenciais por variáveis de ambiente. Celular primeiro.
   - **Aceite:** com mock, login Google cria sessão e leva ao cadastro inicial (novo) ou à área do cliente (existente); conta Google não vira dono nem prestador; nenhum segredo no repositório; variáveis no `.env.example`; testes.
4. **Cadastro inicial do cliente (nome e telefone) no primeiro acesso** (MERGE, M)
   - **Fazer:** tela e server action que pedem nome e telefone (BR), validam e criam o perfil vinculado ao usuário logado. Enquanto não existir, o guard redireciona para cá. Idempotente; não cria perfil para outro usuário.
   - **Aceite:** primeiro acesso sem perfil é forçado ao formulário e depois cai na área do cliente; inválidos rejeitados no servidor; reenvio não duplica; só cria para si mesmo; testes.
5. **Login do cliente por link mágico via Resend** (MERGE, M)
   - **Fazer:** token aleatório de uso único, só hash em `reforma_facil`, expiração curta (ex.: 15 min), limite por e-mail/IP, resposta neutra. Ao consumir, cria sessão e segue o mesmo fluxo de primeiro acesso do Google. Chave do Resend por variável.
   - **Aceite:** token expira, uso único, hash; pedidos limitados por taxa; mesma mensagem para e-mail conhecido ou não; Resend mockado nos testes; `.env.example` atualizado.
6. **Configurar Resend e Google para clientes em produção** (DEPLOY, P — tarefa humana)
   - **Fazer:** no Resend, verificar o domínio e criar a chave; no Google, incluir o redirect URI de produção e publicar a tela de consentimento para usuários externos. Segredos no Dokploy, sem afetar o Maestro. Testar os dois logins em produção.
   - **Aceite:** em produção, e-mail novo entra pelo link mágico e conta Google não dona entra e cria o perfil; segredos só no ambiente; login dos donos e o Maestro intactos.

#### MIT 5.2 — Tela principal com escolha de segmento e subsegmento
A tela principal do site é o ponto de entrada do cliente final, onde ele escolhe o segmento e o subsegmento do serviço.

##### Issue — Tela principal pública com escolha de segmento e subsegmento
> Página inicial do site, para celular primeiro. Lista os segmentos ativos; ao escolher um, mostra os subsegmentos ativos; ao escolher o subsegmento, leva ao pedido de orçamento (pedindo login se o cliente não estiver logado).

1. **Página inicial mobile-first com escolha de segmento e subsegmento** (MERGE, M)
   - **Fazer:** home pública; segmentos ativos; ao escolher, subsegmentos ativos; ao escolher, `/orcamento?segmento=..&subsegmento=..`. Sem login → login e volta ao pedido. Estados de carregando, vazio e erro. Só dados públicos (nome/slug). *(As tabelas de segmentos já existem no objetivo 3; não recriar.)*
   - **Aceite:** em ~375px lista só ativos; segmento mostra só seus subsegmentos ativos; subsegmento leva à rota com os parâmetros; sem login passa pelo login e retorna; vazio e erro tratados; testes de componente/navegação; nada interno exposto.

#### MIT 5.3 — Cliente envia as informações do orçamento
Depois de escolher o subsegmento, o cliente manda as informações importantes para os profissionais daquele subsegmento conseguirem orçar.

##### Issue — Formulário de pedido de orçamento do cliente
> Depois de escolher segmento e subsegmento, o cliente final preenche: cidade e bairro, descrição do serviço, fotos, prazo desejado e as perguntas personalizadas do subsegmento (cadastradas pelos donos na tela de segmentos). O pedido fica salvo para os prestadores daquele subsegmento e região orçarem.

1. **Migration: tabelas de pedido de orçamento, respostas e fotos** (DEPLOY, P)
   - **Fazer:** `pedido_orcamento` (cliente, subsegmento_id, cidade, bairro, descrição, prazo desejado, status, criado_em), `pedido_orcamento_resposta` (pedido_id, pergunta_id, valor) e `pedido_orcamento_foto` (pedido_id, chave no R2, tipo, tamanho). Índices por subsegmento + cidade/bairro. Não recriar segmentos, subsegmentos ou perguntas.
   - **Aceite:** aplica e reverte em banco limpo; só reforma_facil; FKs para subsegmento e pergunta existentes; foto guarda só a chave, nunca URL pública.
2. **API de criação do pedido com validação e checagem de acesso** (MERGE, M)
   - **Fazer:** recebe cidade, bairro, descrição, prazo, subsegmento e respostas. Valida obrigatórios, tamanhos, subsegmento ativo, pergunta pertencente ao subsegmento e obrigatórias respondidas. Exige cliente (ou dono) logado; grava em transação; queries parametrizadas. Inclui listagem por subsegmento e região para prestadores, sem contato do cliente.
   - **Aceite:** testes: pedido válido salvo; sem login rejeitado; pergunta de outro subsegmento ou obrigatória faltando rejeitada; entradas inválidas rejeitadas; listagem por subsegmento e região traz só o pedido correspondente e sem contato.
3. **Upload de fotos do pedido para o R2 privado e entrega com checagem de acesso** (MERGE, M)
   - **Fazer:** envio ao bucket privado (URL pré-assinada curta ou via servidor), credenciais só por env. Valida tipo (imagem), tamanho e quantidade. Cada foto servida por rota que confere o papel (donos, cliente autor, prestador do pedido). Nunca URL pública. Registra a chave.
   - **Aceite:** rejeita não imagem ou grande demais; leitura só pela rota autenticada; sem permissão → 403/404; bucket sem URL pública nem o código a retorna; nenhum segredo no repositório.
4. **Tela do formulário de pedido (celular primeiro)** (MERGE, M)
   - **Fazer:** cidade, bairro, descrição, prazo, fotos (captura pela câmera, redução da imagem antes do envio) e perguntas do subsegmento carregadas dinamicamente. Linguagem simples, erros claros, confirmação ao enviar.
   - **Aceite:** em celular o cliente preenche e envia; perguntas são as do subsegmento; erros nos campos; fotos reduzidas; após o envio o pedido está salvo e aparece a confirmação; teste do fluxo feliz.

---

### OBJETIVO 6 — Prestador vê e pega pedidos

**Descrição:** Depois que o cliente cria o pedido de orçamento, ele cai numa fila. Os prestadores do subsegmento daquele pedido veem essa fila e escolhem os pedidos que querem pegar para orçar.
**Ordem sugerida:** status → fila → detalhe → pegar → chat → avisos → soltar → cancelar.

#### MIT 6.1 — Status do pedido *(fazer primeiro neste objetivo)*
O pedido mostra em que ponto está (aberto, pego, visita marcada, orçado, cancelado) para cliente e prestador.

##### Issue — Status e histórico do pedido
> Status do pedido: aberto, pego, visita marcada, orçado, em negociação, fechado, concluído, cancelado. Mudanças registradas com data e autor, visíveis para cliente, prestador e donos.

1. **Status do pedido e histórico de mudanças (regra e registro)** (MERGE, M)
   - **Fazer:** usar as tabelas do pedido existentes (não recriar). Regra de status com as transições permitidas (incluir também "expirado" para orçamento, ver objetivo 8). Cada mudança grava data/hora e autor numa tabela de histórico (criar se não existir).
   - **Aceite:** mudança válida atualiza o pedido e grava histórico com data e autor; transição inválida recusada; testes das transições; nenhuma tabela do pedido recriada; só reforma_facil.
2. **Exibir status e histórico para cliente, prestador e donos** (MERGE, M)
   - **Fazer:** status atual e linha do tempo por perfil (cliente vê os seus, prestador os que lhe cabem, donos tudo); prestador e donos mudam o status conforme a regra.
   - **Aceite:** os três perfis veem status e histórico com data e autor; cada um só o que lhe pertence (donos tudo); sem login negado; teste de visibilidade por perfil.

#### MIT 6.2 — Fila de pedidos do prestador
O prestador vê só os pedidos do subsegmento e da cidade que ele atende.

##### Issue — Fila de pedidos abertos do prestador
> O prestador vê só os pedidos abertos dos subsegmentos e da cidade que atende, do mais novo para o mais antigo. Filtro aplicado no servidor.

1. **Consulta no servidor da fila filtrada por subsegmento e cidade** (MERGE, M)
   - **Fazer:** a partir do prestador da sessão (nunca de parâmetro do cliente), pedidos com status aberto cujos subsegmento e cidade estejam entre os que ele atende, do mais novo ao mais antigo, paginados. Não recriar tabelas. Só os campos da fila, sem contato/endereço completo do cliente.
   - **Aceite:** filtro 100% no servidor; prestador nunca recebe subsegmento ou cidade que não atende; não abertos ficam de fora; ordem correta; sem subsegmentos/cidades → lista vazia; sem sessão de prestador → 401/403; sem contato sensível; testes; nenhuma tabela criada.
2. **Tela da fila de pedidos do prestador (celular primeiro)** (MERGE, P)
   - **Fazer:** página para o prestador logado com cartões (subsegmento, cidade, data, resumo), estado vazio claro e paginação ou carregar mais.
   - **Aceite:** fila em tela pequena do mais novo ao mais antigo; vazio e erro tratados; visitante e outros papéis não acessam; nenhuma filtragem no cliente; lint e build passam.

#### MIT 6.3 — Detalhe do pedido
Mostra fotos, respostas das perguntas do subsegmento, cidade, descrição e prazo.

##### Issue — Tela de detalhe do pedido para o prestador
> Mostra subsegmento, cidade e bairro, descrição, fotos (privadas, via R2), prazo desejado e respostas às perguntas do subsegmento. Antes de pegar, sem dados de contato do cliente.

1. **API/consulta do detalhe do pedido para prestador (sem contato do cliente)** (MERGE, M)
   - **Fazer:** rota server-side com subsegmento, cidade, bairro, descrição, prazo e respostas. Nada de nome, telefone ou e-mail do cliente antes de pegar. Exige sessão de prestador; 404 para inexistente.
   - **Aceite:** testes: (1) prestador recebe os campos; (2) nenhum campo de contato; (3) sem sessão ou não prestador → 401/403; (4) inexistente → 404; (5) sem migration nova; só reforma_facil.
2. **Fotos privadas do pedido via R2 com URLs assinadas** (MERGE, M)
   - **Fazer:** URLs assinadas curtas geradas no servidor depois de checar sessão de prestador e pedido. Nada de URL pública nem chave no cliente.
   - **Aceite:** prestador recebe URLs com expiração curta; sem sessão ou perfil não recebe; URLs expiram; nenhuma credencial no bundle nem nos logs; fotos inacessíveis sem assinatura.
3. **Tela de detalhe do pedido no painel do prestador** (MERGE, M)
   - **Fazer:** subsegmento, cidade, bairro, descrição, galeria, prazo, perguntas e respostas; estados carregando, sem fotos, 404 e acesso negado; sem contato do cliente; responsiva.
   - **Aceite:** prestador vê tudo; contato não aparece no HTML nem nas respostas de rede; vazio, 404 e negado funcionam; sem login vai ao login de e-mail e senha; testes.

#### MIT 6.4 — Pegar o pedido (exclusivo)
Só um prestador pode pegar cada pedido; depois de pego, sai da fila dos outros.

##### Issue — Pegar pedido com exclusividade
> Botão pegar pedido. Só um prestador pega cada pedido (trava no banco contra corrida). Depois de pego, sai da fila dos outros e aparece em meus pedidos.

1. **Endpoint de pegar pedido com trava atômica no banco** (MERGE, M)
   - **Fazer:** se faltar coluna de prestador/status/data em que foi pego, adicionar por migration em reforma_facil. Atribuição atômica (`UPDATE ... WHERE id=? AND prestador_id IS NULL` ou `SELECT ... FOR UPDATE`); quem perde recebe 409 "pedido já foi pego". Só prestador autenticado; id da sessão; donos e clientes não pegam.
   - **Aceite:** teste com duas requisições simultâneas: uma vence, outra 409; pedido com um único prestador; sem sessão de prestador → 401/403; prestador da sessão; só reforma_facil; nada recriado.
2. **Fila de pedidos só com pedidos livres e tela Meus pedidos** (MERGE, M)
   - **Fazer:** fila só com não pegos; "Meus pedidos" com os pegos pelo prestador logado; botão "Pegar pedido" na fila; em 409 avisa e atualiza; após sucesso some da fila e aparece em Meus pedidos.
   - **Aceite:** pedido pego não aparece para outro prestador e aparece em Meus pedidos de quem pegou; Meus pedidos não lista de outros; 409 tratado com mensagem e fila atualizada; testes da fila, Meus pedidos e botão.

#### MIT 6.5 — Chat entre prestador e cliente no pedido
Depois de pegar o pedido, o prestador manda mensagem ao cliente pelo detalhe do pedido para pedir mais detalhes, e o cliente responde por lá.

##### Issue — Chat do pedido entre prestador e cliente
> Depois que o prestador pega o pedido, os dois trocam mensagens no detalhe do pedido. Só os dois e os donos veem. Histórico salvo.

*Sem tarefas aceitas no Maestro. Proposta do decompositor (pronta, não aceita):*
1. **Tabela e API de mensagens do pedido** (DEPLOY, M)
   - **Fazer:** tabela de mensagens (id, pedido_id FK, autor_id, texto, criado_em) em reforma_facil. Rotas para listar (histórico ordenado) e enviar. Só o prestador que pegou, o cliente do pedido e os donos leem/enviam; outros → 403. Só envia depois que o prestador pegou. Texto não vazio e com limite. Usar a sessão existente.
   - **Aceite:** migration só em reforma_facil e reversível; participante envia e lista com histórico persistido; terceiro e não autenticado barrados (403/401); envio antes de pegar recusado; texto vazio ou grande recusado; nenhuma tabela de pedido/login recriada.
2. **Chat no detalhe do pedido (tela)** (MERGE, M)
   - **Fazer:** componente de chat no detalhe do pedido: histórico e campo de envio; só para prestador que pegou, cliente e donos; atualiza ao enviar e por recarga periódica simples; erros e estado vazio; texto escapado.
   - **Aceite:** prestador envia e o cliente vê e responde pelo mesmo detalhe; ao recarregar o histórico continua; quem não é participante nem dono não vê; HTML aparece como texto; teste do fluxo.

#### MIT 6.6 — Avisos de pedido, mensagem e orçamento
Avisa o prestador de pedido novo e de mensagem, e o cliente de mensagem e de orçamento recebido.

##### Issue — Avisos de pedido novo, mensagem e orçamento
> Avisa o prestador de pedido novo no subsegmento e cidade dele e de mensagem nova; avisa o cliente de mensagem, visita e orçamento recebido. Aviso dentro do app e por e-mail (Resend).

*Sem tarefas aceitas no Maestro. Proposta do decompositor (pronta, não aceita):*
1. **Tabela de avisos e serviço de criação de avisos no app** (DEPLOY, M)
   - **Fazer:** tabela de avisos (destinatário, tipo, referência ao pedido/mensagem/orçamento, lida_em, criada_em) em reforma_facil. Serviço central que cria o aviso e dispara o e-mail. Tipos: `pedido_novo`, `mensagem`, `visita`, `orcamento_recebido`.
   - **Aceite:** migration só em reforma_facil; não altera tabelas de pedido e login; teste cria aviso para o destinatário certo e cada usuário só lê os próprios.
2. **Aviso dentro do app: listagem, contador e marcar como lido** (MERGE, M)
   - **Fazer:** endpoints e UI (sino com contador de não lidos e lista) para prestador e cliente; marcar como lido.
   - **Aceite:** usuário vê só os seus; contador correto; marcar como lido persiste; sem login negado; testes de isolamento.
3. **Envio de e-mail dos avisos pelo Resend** (MERGE, M)
   - **Fazer:** template por tipo com link para o app; falha não quebra a ação de origem, é registrada e pode ser reenviada; documentar `RESEND_API_KEY` e remetente.
   - **Aceite:** cada aviso dispara e-mail; falha registrada sem derrubar a requisição; chave só por env; testes com Resend simulado.
4. **Avisar prestadores de pedido novo no subsegmento e cidade** (MERGE, M)
   - **Aceite:** pedido novo avisa só prestadores ativos do subsegmento e cidade; de fora não recebem; sem duplicidade; testes de correspondência e não correspondência.
5. **Avisar mensagem nova, visita e orçamento recebido** (MERGE, M)
   - **Fazer:** mensagem avisa o outro participante; visita agendada e orçamento recebido avisam o cliente; link para o pedido.
   - **Aceite:** cada evento avisa (app + e-mail) só o destinatário certo; quem envia não é avisado; testes por tipo.

#### MIT 6.7 — Prestador solta o pedido
O prestador pode desistir do pedido que pegou, e o pedido volta para a fila dos outros prestadores.

##### Issue — Prestador solta o pedido de volta para a fila
> O prestador desiste do pedido que pegou; o pedido volta para a fila aberta e o cliente é avisado.

*Sem tarefas no Maestro (decompositor não rodou). Escopo para a sessão:* ação "Soltar pedido" só para o prestador que pegou; limpa o prestador de forma atômica, status volta a "aberto" com registro no histórico; o pedido reaparece na fila dos prestadores do subsegmento e cidade; aviso ao cliente (app + e-mail); testes de autorização (só quem pegou), da volta à fila e do aviso.

#### MIT 6.8 — Cliente cancela o pedido
O cliente pode cancelar o pedido de orçamento; ele sai da fila e o prestador que pegou é avisado.

##### Issue — Cliente cancela o pedido
> O cliente cancela o pedido de orçamento; ele sai da fila e o prestador que pegou é avisado.

*Sem tarefas no Maestro. Escopo para a sessão:* ação "Cancelar pedido" só para o cliente dono; status "cancelado" com histórico; sai da fila e de novas ações (pegar, chat, orçamento); se havia prestador, ele é avisado; definir em quais status ainda pode cancelar (ex.: até o fechamento); testes de autorização, da saída da fila e do aviso.

---

### OBJETIVO 7 — Donos acompanham os pedidos *(logo depois do objetivo 6)*

**Descrição:** Os donos veem todos os pedidos criados, quais estão com cada prestador, em que status estão e os detalhes de cada um (informações, fotos, chat, orçamento, fechamento). Inclui os pedidos recém-abertos que ninguém pegou.
*Nenhuma issue deste objetivo tem tarefas no Maestro. Todas: só perfil dono, checado no servidor; as partes de orçamento, negociação, fechamento e avaliação aparecem conforme os objetivos 8, 9 e 10 forem entrando.*

#### MIT 7.1 — Lista de todos os pedidos
Os donos veem todos os pedidos, com filtros por status, prestador, cidade e subsegmento.
##### Issue — Lista de pedidos para os donos com filtros
> Donos veem todos os pedidos, com filtros por status, prestador, cidade, subsegmento e período.

*Escopo:* consulta paginada no servidor com os cinco filtros; tela com filtros e cartões/tabela; 401/403 para não dono; testes dos filtros e do acesso.

#### MIT 7.2 — Detalhe completo do pedido para os donos
Os donos veem tudo de um pedido: informações, fotos, chat, orçamento, negociação, fechamento e histórico.
##### Issue — Detalhe completo do pedido para os donos
> Donos veem informações, fotos, chat, visitas, orçamentos, negociação, fechamento, avaliação e histórico de status do pedido.

*Escopo:* reaproveitar as consultas existentes com permissão de dono (inclusive contato do cliente e fotos por URL assinada); somente leitura nesta issue; testes de acesso.

#### MIT 7.3 — Pedidos por prestador
Os donos veem os pedidos que cada prestador pegou e em que status estão.
##### Issue — Pedidos por prestador
> Na tela de cada prestador, os donos veem os pedidos que ele pegou, o status de cada um e a avaliação média.

*Escopo:* seção na tela do prestador (objetivo 4) com os pedidos dele e a média (reaproveitar a consulta de média do objetivo 10 quando existir).

#### MIT 7.4 — Painel com números
Os donos veem pedidos abertos, fechados e o valor fechado.
##### Issue — Painel de números para os donos
> Painel com pedidos abertos, em negociação, fechados e concluídos, e valor total fechado no período.

*Escopo:* contagens por status e soma do valor dos negócios fechados num período escolhido; testes com dados conhecidos. Se a comissão configurável existir, mostrar a comissão estimada (ver seção 6).

---

### OBJETIVO 8 — Orçamento

**Descrição:** Depois de pegar o pedido, o prestador pode marcar uma visita técnica quando precisa ver o local, ou já mandar direto o orçamento com valor e datas. O cliente aceita ou negocia data e valor.
*Decisão do dono: a visita técnica e o envio do orçamento valem aqui, dentro do Orçamento; antes disso só existe pegar o pedido e conversar. Nenhuma issue deste objetivo tem tarefas no Maestro. Cada issue precisa de migration (se houver dado novo) só em reforma_facil, autorização no servidor (só o prestador que pegou e o cliente do pedido; donos leem), registro no histórico de status, aviso ao outro lado (serviço de avisos do MIT 6.6) e testes.*

#### MIT 8.1 — Visita técnica (opcional)
Quando precisa ver o local para orçar, o prestador combina com o cliente um horário para a visita. Se não precisar, ele pula essa etapa e manda o orçamento direto.
##### Issue — Agendar visita técnica opcional
> No pedido pego, o prestador propõe data e horário de visita; o cliente aceita ou sugere outro. Opcional: o prestador pode pular e mandar o orçamento direto.

*Escopo:* tabela de visitas (pedido, data/hora proposta, quem propôs, situação); proposta do prestador, aceite ou nova sugestão do cliente; ao confirmar, status "visita marcada"; aviso ao cliente (tipo `visita`).

#### MIT 8.2 — Enviar orçamento
O prestador envia o orçamento com o valor, as datas em que pode fazer o serviço e uma observação, depois da visita ou direto.
##### Issue — Prestador envia orçamento com valor e datas
> Formulário do prestador: valor, uma ou mais datas em que pode fazer o serviço e observação. Cliente vê o orçamento no pedido.

*Escopo:* tabela de orçamentos (pedido, prestador, valor, datas propostas, observação, validade, situação); formulário no detalhe do pedido; cliente vê no pedido; status "orçado"; aviso `orcamento_recebido`.

#### MIT 8.3 — Aceite, contraproposta e negociação do orçamento
O cliente aceita uma das datas propostas pelo prestador ou indica outras datas, e pode pedir um valor diferente. O prestador aceita ou recusa a contraproposta. Quando os dois concordam com valor e data, segue para o fechamento.
##### Issue — Aceite e contraproposta de data e valor
> Cliente aceita uma das datas, ou sugere outras datas e/ou pede outro valor. Prestador aceita ou recusa a contraproposta. Rodadas registradas no histórico. Acordo de valor e data leva ao fechamento.

*Escopo:* rodadas de negociação (quem propôs, valor, datas, resposta); status "em negociação"; acordo de valor e data dispara a confirmação do negócio (MIT 9.1).

#### MIT 8.4 — Cliente recusa o orçamento
O cliente pode recusar o orçamento de vez, encerrando a negociação com aquele prestador.
##### Issue — Cliente recusa o orçamento
> Cliente recusa o orçamento de vez, encerrando a negociação com aquele prestador; prestador é avisado.

*Escopo:* definir na sessão o que acontece com o pedido depois da recusa (encerra ou volta para a fila); registrar no histórico; aviso ao prestador.

#### MIT 8.5 — Validade do orçamento
O orçamento tem prazo de validade; depois dele expira e não pode mais ser aceito.
##### Issue — Validade do orçamento
> Orçamento tem data de validade; depois dela expira e não pode ser aceito. Status muda para expirado.

*Escopo:* data de validade no orçamento; aceite recusado após a data (checado no servidor); job ou checagem na leitura que marca "expirado"; testes de borda.

#### MIT 8.6 — Remarcar ou cancelar a visita técnica
Prestador ou cliente podem remarcar ou cancelar a visita técnica combinada.
##### Issue — Remarcar ou cancelar visita técnica
> Prestador ou cliente remarcam ou cancelam a visita; o outro é avisado.

---

### OBJETIVO 9 — Fechamento do negócio

**Descrição:** O cliente aceita o orçamento do prestador e o negócio é fechado. No aceite, cliente e prestador combinam a data do serviço.
*Nenhuma issue tem tarefas no Maestro. Mesmas regras gerais do objetivo 8.*

#### MIT 9.1 — Confirmação do negócio fechado
Com valor e data acordados no orçamento, o negócio é confirmado para cliente e prestador, com o serviço agendado.
##### Issue — Confirmação do negócio fechado
> Com valor e data acordados, o pedido vira negócio fechado com serviço agendado; cliente e prestador recebem a confirmação.

*Escopo:* registro do negócio (pedido, prestador, cliente, valor acordado, data do serviço); status "fechado"; avisos aos dois. Esse valor alimenta o painel dos donos (MIT 7.4) e a futura comissão.

#### MIT 9.2 — Remarcar ou cancelar o serviço agendado
Depois do negócio fechado, prestador ou cliente podem remarcar ou cancelar o serviço agendado.
##### Issue — Remarcar ou cancelar o serviço agendado
> Depois do fechamento, prestador ou cliente remarcam ou cancelam o serviço; o outro é avisado e o status é atualizado.

#### MIT 9.3 — Serviço concluído
O prestador marca o serviço como feito e o cliente confirma a conclusão.
##### Issue — Conclusão do serviço
> Prestador marca o serviço como feito (com fotos opcionais); cliente confirma a conclusão. Status vira concluído.

*Escopo:* marcação pelo prestador (fotos opcionais seguindo as regras de foto privada no R2) e confirmação pelo cliente; status "concluído". **Este evento dispara o aviso de comentário (MIT 10.5).**

---

### OBJETIVO 10 — Comentários sobre o serviço realizado pelo profissional

**Descrição:** Após a realização do serviço, permitir comentários sobre o trabalho do profissional (prestador de serviço).
*Substitui o MIT cancelado "Avaliação do prestador" do objetivo 9; a issue dele veio para o MIT 10.1.*

> **Atenção, sobreposição (o dono aceitou as duas propostas):** as issues 10.1 e 10.3 têm cada uma uma migration de avaliações, e as duas mostram a média no perfil. **Criar uma única tabela de avaliações** (prestador, cliente, serviço/negócio, nota 1–5, comentário, visibilidade com padrão visível, datas; uma por serviço concluído) e **uma única consulta de média** (só visíveis), reaproveitada pela visão dos donos (10.1, tarefa 4), pela seção do perfil (10.3), pela tela "Pedidos por prestador" (7.3) e pela moderação (10.4).

#### MIT 10.1 — Cliente comenta e avalia o serviço concluído
Cliente dá nota, comentário e fotos após o serviço concluído.
##### Issue — Avaliação do prestador pelo cliente
> Após a conclusão, cliente dá nota de 1 a 5 e comentário. Média aparece no perfil do prestador para os donos.

1. **Modelo e migração da avaliação no schema reforma_facil** (DEPLOY, P)
   - **Fazer:** tabela de avaliações (id, serviço/orçamento, prestador, cliente, nota 1–5, comentário, criado em); reversível; CHECK 1–5; uma por serviço concluído.
   - **Aceite:** roda e reverte só em reforma_facil; nota 1–5 e unicidade por serviço testadas; nada fora do schema alterado.
2. **API para o cliente avaliar serviço concluído** (MERGE, M)
   - **Fazer:** endpoint autenticado; valida no servidor: cliente dono do serviço, serviço concluído, ainda não avaliado, nota inteira 1–5, comentário com limite e sanitizado.
   - **Aceite:** testes de sucesso, não concluído, outro cliente, duplicada, nota fora de 1–5 e sem login.
3. **Tela do cliente para avaliar o serviço concluído** (MERGE, M)
   - **Aceite:** formulário só para serviço concluído e não avaliado; envio válido mostra a avaliação registrada; erros da API exibidos; teste de componente ou e2e.
4. **Média de avaliações no perfil do prestador (visão dos donos)** (MERGE, M)
   - **Fazer:** média e quantidade, com lista de comentários; só donos.
   - **Aceite:** média correta (teste com valores conhecidos) e contagem; sem avaliações → estado vazio; não dono → acesso negado na API e na tela.

> As fotos citadas no MIT não têm tarefa. Se entrarem, seguir as regras de foto privada.

#### MIT 10.2 — Prestador responde ao comentário
##### Issue — Prestador responde ao comentário do cliente
> O prestador pode responder uma vez a cada comentário recebido; a resposta aparece junto do comentário.

1. **Resposta do prestador: migration e API (uma resposta por comentário)** (DEPLOY, M)
   - **Fazer:** estrutura da resposta em reforma_facil (unicidade por comentário, autor, data); endpoint para responder; resposta incluída na leitura dos comentários. Só o prestador do serviço responde; uma por comentário; texto não vazio e com limite.
   - **Aceite:** migration só em reforma_facil e reversível; testes: dono do serviço responde; segunda resposta rejeitada (inclusive em concorrência, por restrição no banco); outros usuários e não autenticado sem autorização; texto vazio ou longo rejeitado; listagem devolve a resposta junto; migration confirmada em produção.
2. **Resposta do prestador: interface de responder e exibição junto do comentário** (MERGE, M)
   - **Aceite:** prestador vê o formulário só em comentário sem resposta e consegue enviar; depois a resposta aparece e o formulário some; cliente e donos veem a resposta sem formulário; erro da API aparece; HTML escapado.

#### MIT 10.3 — Comentários e média no perfil do prestador
##### Issue — Perfil do prestador com comentários e nota média
> Mostrar no perfil do prestador a nota média, a quantidade de avaliações e a lista de comentários visíveis.

1. **Migration de avaliações no schema reforma_facil** (MERGE, P) — *unificar com a 10.1 (ver atenção acima)*
   - **Aceite:** aplica e reverte limpa; objetos qualificados em reforma_facil; nota 1–5; campo de visibilidade com padrão seguro; índice por prestador e visibilidade; nada fora do schema; sem segredos.
2. **Consulta de nota média, contagem e comentários visíveis** (MERGE, M)
   - **Fazer:** resumo de um prestador: média, quantidade e lista paginada dos visíveis, do mais recente; só visíveis contam; sem telefone/e-mail (só nome de exibição e data); exige login.
   - **Aceite:** testes: sem avaliações (média nula, contagem 0), arredondamento, ocultas fora da média/contagem/lista, paginação e ordem; sem dados de contato; sem login recusado; lint e testes.
3. **Seção de avaliações na tela de perfil do prestador** (MERGE, M)
   - **Aceite:** média com estrelas, contagem e comentários visíveis corretos; estado vazio "Ainda sem avaliações"; carregar mais; legível no celular; HTML/script aparece como texto; sem contato do autor; lint, build e testes.

#### MIT 10.4 — Donos moderam os comentários
Donos podem ocultar comentários ofensivos.
##### Issue — Moderação de comentários pelos donos
> Donos veem todos os comentários e podem ocultar ou reexibir os ofensivos, com motivo registrado.

1. **Migration: status de moderação e log de moderação dos comentários** (DEPLOY, P)
   - **Aceite:** aplica e reverte; só reforma_facil; visível/oculto nos comentários (visível por padrão); tabela de registro (comentário, dono, ação, motivo obrigatório, data).
2. **API de moderação: listar todos, ocultar e reexibir com motivo** (MERGE, M)
   - **Aceite:** dono lista todos e oculta/reexibe com motivo, gerando registro; sem motivo rejeitado; cliente, prestador e anônimo → 403/401; oculto some das listagens públicas e volta ao reexibir.
3. **Tela de moderação para donos** (MERGE, M)
   - **Aceite:** dono vê todos, oculta e reexibe com motivo; não confirma sem motivo; mostra histórico de motivos; inacessível a clientes e prestadores; teste do fluxo.

#### MIT 10.5 — Aviso ao cliente pedindo o comentário
##### Issue — Aviso ao cliente pedindo avaliação após o serviço
> Quando o serviço é concluído, avisar o cliente (e-mail via Resend e aviso no app) com link para comentar; um lembrete se não comentar.

1. **Registrar conclusão do serviço e gatilho de aviso (schema reforma_facil)** (MERGE, M)
   - **Aceite:** migration só em reforma_facil; ao concluir um serviço cria um único aviso pendente (idempotente se concluir duas vezes); teste do gatilho.
2. **Enviar e-mail via Resend com link para comentar** (MERGE, M)
   - **Aceite:** e-mail enviado com link correto (Resend mockado); nenhuma chave no repositório; o link só permite comentar ao cliente do serviço (ou token de uso único com expiração); falha de envio registrada sem derrubar a conclusão.
3. **Aviso no app com link para comentar** (MERGE, P)
   - **Aceite:** cliente com serviço concluído sem comentário vê o aviso; após comentar some; outro cliente ou perfil não vê; testes.
4. **Lembrete único se o cliente não comentar** (DEPLOY, M)
   - **Aceite:** sem comentário após o prazo (ex.: 3 dias, configurável) gera 1 lembrete; com comentário não gera; job repetido não duplica; agendamento documentado.

> Reaproveitar a tabela e o serviço de avisos do MIT 6.6 em vez de criar outra estrutura.

### OBJETIVO 12 — Aplicativo e notificações no celular

**Descrição:** O site funciona como aplicativo (instalado na tela de início, abre sem a barra do navegador) e manda notificação no celular para todo aviso. Prestador e cliente são convidados a instalar e ativar ao entrar; todos têm em Minha conta o lugar de ativar, desativar e testar.

#### MIT 12.1 — Site instalável
1. **Manifest, ícones e abertura do app** (MERGE, P)
   - **Aceite:** `/manifest.webmanifest` com nome, `display: standalone`, `start_url: /app`, ícones 192, 512 e maskable; `/app` leva quem está logado para a sua área e os demais para a página inicial; a imagem Docker serve `public/` (ícones e `/sw.js`).
2. **Service worker** (MERGE, P)
   - **Aceite:** `/sw.js` sem cache; mostra a notificação com título, texto e ícone; ao tocar, abre ou foca o app no link do aviso, só para caminhos do próprio app; não guarda páginas em cache.

#### MIT 12.2 — Notificações (Web Push)
1. **Inscrições de aparelho no schema reforma_facil** (DEPLOY, P)
   - **Aceite:** tabela `push_inscricao` (usuário, endpoint único, chaves, aparelho) e `aviso.push_enviado_em`, só em reforma_facil; apagar o usuário apaga as inscrições.
2. **Notificação para todo aviso** (MERGE, M)
   - **Aceite:** todo aviso criado por `notify()` vai para os aparelhos do destinatário e de mais ninguém, com o mesmo texto do sininho (nada a mais do cliente); vale o limite de 10 min dos avisos da negociação; `email: false` desliga só o e-mail; aparelho cancelado (404/410) é apagado; falha no push não derruba a ação; usuário desativado não recebe; sem `VAPID_*` nada é enviado e nada quebra.
3. **Ativar, desativar e testar** (MERGE, M)
   - **Aceite:** só com sessão (qualquer papel); dono da inscrição sempre da sessão; endpoint `https` validado com limite de tamanho; mesmo aparelho com outra pessoa logada passa a notificar essa pessoa; desativar só apaga a própria inscrição; no máximo 10 aparelhos por pessoa; teste com limite (5 em 10 min) e só para os aparelhos de quem pediu.

#### MIT 12.3 — Convite e lugar de ativar
1. **Cartão no Início do prestador e do cliente** (MERGE, M)
   - **Aceite:** dois passos (instalar; ativar notificações) com a instrução certa para Android, iPhone e computador; no iPhone, ativar só depois de instalar; bloqueadas → como desbloquear; "Agora não" esconde por 7 dias neste aparelho; some quando os passos estão feitos.
2. **Seção "Aplicativo e notificações" em Minha conta** (MERGE, P)
   - **Aceite:** para prestador, cliente e dono; mostra o estado deste aparelho; botões ativar, desativar e "Enviar notificação de teste" com o resultado ("Enviamos para N aparelho(s). Chegou?").

> Variáveis: `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` (gerar com `npx web-push generate-vapid-keys`).

---

## 6. Pontos em aberto (decidir antes ou durante a sessão)

1. **Critério de aceite vazio no Maestro:** só "Perguntas personalizadas por subsegmento" (proposta na própria tarefa).
2. **Issues sem tarefas aceitas no Maestro:** chat e avisos têm propostas prontas do decompositor (incluídas acima); soltar pedido, cancelar pedido e todos os objetivos 7, 8 e 9 estão só com a descrição da issue e um escopo sugerido.
3. **Comissão de 15% configurável e forma de pagamento:** estão no modelo de negócio, sem objetivo nem issue.
4. **Textos antigos com login Google para donos** (objetivo 1 e manual): vale e-mail e senha.
5. **Tabela única de avaliações** e consulta única de média (objetivo 10).
6. **Status "expirado"** do orçamento (8.5) e o destino do pedido após recusa (8.4) precisam entrar na regra de status (MIT 6.1).
7. **Tabela única de avisos** para o MIT 6.6 e o 10.5.

---

## 7. Como entregar

- Seguir a ordem da seção 5, um objetivo por vez, commits pequenos por tarefa.
- Cada tarefa com testes automatizados; `npm run build`, lint e testes sempre verdes.
- Tarefas **DEPLOY** ou **tarefa humana** (variáveis no Dokploy, Resend, Google, R2, aplicar migration em produção): deixar o código pronto e uma lista do que o dono precisa configurar, com os nomes exatos das variáveis.
- Manter `.env.example` e README (rodar local, migrar, semear, deploy) atualizados.
- Não publicar em produção sem o dono pedir.
