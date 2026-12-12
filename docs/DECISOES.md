# Decisões tomadas durante o desenvolvimento

Pontos que a spec deixa em aberto ou que precisaram de escolha. O dono revisa no fim; o que não servir, muda-se depois.

## Base e ambiente
- **Stack:** Next.js 16 em `src/`, Tailwind 4 + shadcn/ui, Prisma 7 (client gerado em CommonJS em `src/generated/prisma`), Better Auth, Vitest 4, Playwright.
- **Postgres local na porta 5440** (o Windows desta máquina já tem Postgres 15 e 16 nas portas 5432 e 5433). Bancos: `reforma` (dev), `reforma_test` (Vitest) e `reforma_e2e` (Playwright).
- **Migrations com nomes qualificados** `"reforma_facil".`: o Prisma omite o schema quando ele é o da conexão, então `npm run db:migrate -- <nome>` cria a migration, roda `scripts/qualificar-migrations.mjs` e aplica. Um teste falha se alguma migration tiver nome sem o schema.
- **E-mail em desenvolvimento:** sem chave do Resend, os e-mails vão para `.dev-emails/` e aparecem em `/dev/emails` (página que não existe em produção).

## Objetivo 1 — Login
- **Senhas com argon2id** (`@node-rs/argon2`, parâmetros OWASP), no lugar do scrypt padrão do Better Auth.
- **Rotas HTTP de login/senha do Better Auth desligadas** (`disabledPaths`). O login por senha, a troca e a redefinição passam só pelas server actions do app, que aplicam o bloqueio por tentativas, o papel e a política de senha. Ficam ativas só as rotas de sessão (ler sessão, sair) e, no objetivo 5, as de Google e link mágico.
- **Bloqueio:** 5 erros seguidos por e-mail bloqueiam por 15 minutos (`LOGIN_MAX_ATTEMPTS`, `LOGIN_LOCK_MINUTES`). Também há limite por IP: 30 tentativas em 15 minutos. A mensagem é a mesma para e-mail inexistente, senha errada, bloqueio e usuário inativo.
- **`must_change_password` com padrão `false` na tabela**, porque a tabela de usuários é a mesma para clientes (que podem entrar sem senha). O seed dos donos grava `true`.
- **Seed dos donos não altera quem já existe** (nunca sobrescreve uma senha já trocada).
- **"Esqueci a senha"** usa tabela própria com hash do token (o Better Auth guardaria o token em texto). Vale 60 minutos (`PASSWORD_RESET_MINUTES`), uso único e atômico, pedido novo invalida o anterior, e a troca derruba todas as sessões do usuário. Limite: 3 pedidos por e-mail a cada 15 minutos e 10 por IP por hora.
- **Sessão:** 7 dias, renovada uma vez por dia de uso; cookie httpOnly, SameSite=Lax, Secure em produção.
- **Papel errado** numa página: vai para `/acesso-negado`. Em rota de API: 403. Sem sessão: login do perfil (página) ou 401 (API).
- **Uma conta Google nunca se liga a um dono/prestador** (`accountLinking` desligado).

### Revisão de segurança do objetivo 1 (corrigido)
- Mais rotas HTTP do Better Auth desligadas (`/verify-password`, listar/revogar sessões, contas, tokens, verificação de e-mail, login social até o objetivo 5).
- Bloqueio atômico: cada tentativa é reservada no banco antes de conferir a senha; tentativas em paralelo não ganham palpites a mais.
- Troca de senha: limite de 5 tentativas da senha atual a cada 15 minutos e derruba as outras sessões do usuário.
- IP para os limites vem só do cabeçalho do proxy confiável (`TRUSTED_IP_HEADER`, padrão `x-real-ip` do Traefik; com Cloudflare em modo proxy, `cf-connecting-ip`). Chaves de limite guardam hash, não o e-mail/IP; janelas antigas são limpas.
- "Esqueci a senha": token e e-mail são feitos depois da resposta (`after()`), para o tempo não revelar se o e-mail existe; usuário desativado não redefine.
- `npm run dev` escuta só em 127.0.0.1 (a página `/dev/emails` não fica visível na rede).

### Riscos aceitos (para o dono decidir)
- Os três donos começam com a mesma senha inicial (a spec pede uma variável só). Combinar o primeiro acesso dos três no mesmo dia.
- O token de "esqueci a senha" vai na URL (`?token=`) e pode aparecer no log de acesso do proxy; vale 60 minutos e uma vez só.
- Pequena diferença de tempo (milissegundos) entre e-mail existente e inexistente no login.

## Objetivo 3 — Segmentos
- **Desativar um segmento não altera os subsegmentos.** Um subsegmento só aparece para clientes e prestadores se ele e o segmento estiverem ativos. Reativar o segmento traz os subsegmentos como estavam.
- **Seed só cria o que falta, pelo nome.** Não reativa, não reordena e não sobrescreve. Se um dono renomear um subsegmento inicial, o seed volta a criar o nome original na próxima execução (rodar o seed só na instalação).
- **Ordem:** botões ↑ ↓ trocam com o vizinho (segmentos, subsegmentos e perguntas).
- **Perguntas por subsegmento** (aceite que faltava na spec): texto (até 200), tipo (resposta curta, longa, número, sim/não, escolher uma opção), obrigatória ou não, opções (2 a 20, só no tipo "escolher"), ordem e ativa. Sem exclusão.
- **Slug** gerado do nome (sem acento) para as URLs públicas da home e do pedido.
- Telas dos donos usam server actions; cada action checa o papel "dono" no servidor antes de tudo.

## Objetivo 4 — Prestadores
- **O prestador é um usuário com papel "prestador"** + um perfil (`prestador`: telefone, CPF/CNPJ). Nome, e-mail e "ativo" ficam no usuário, para o login e a checagem de sessão usarem uma fonte só.
- **Telefone** guardado só com dígitos e DDI 55 (formato do WhatsApp); **documento** aceita CPF ou CNPJ válido (dígitos verificadores).
- **Cidades:** tabela `cidade` (nome + UF) que cresce quando um dono adiciona uma cidade a um prestador. O cliente vai escolher a cidade numa lista com as cidades atendidas por algum prestador ativo, o que garante o casamento com a fila. Bairros: não entraram (a spec diz "opcionalmente").
- **Subsegmentos:** só ativos podem ser escolhidos; um já ligado que ficou inativo continua aparecendo (marcado "inativo") e pode ser mantido.
- **Desativar prestador:** ele não entra mais, as sessões abertas caem e os convites pendentes são cancelados. Nada é apagado.
- **Convite:** token de 32 bytes, só o hash no banco, vale 1 dia, uso único atômico. Gerar um novo cancela os pendentes ainda válidos. Não dá para convidar quem já criou a senha (esse usa "Esqueci a senha") nem prestador desativado. O link aparece só logo depois de gerar, com botões "Copiar" e "Enviar pelo WhatsApp" (`wa.me/<telefone>?text=<mensagem>`).

### Revisão de segurança dos objetivos 3 e 4 (corrigido)
- Aceitar convite: limite de 20 tentativas por IP por hora, e o hash da senha (caro) só é calculado se o convite valer.
- Corrigir telefone ou e-mail do prestador cancela os convites pendentes; trocar o e-mail também derruba sessões e links de redefinição abertos.
- Gerar convite trava a linha do prestador (`SELECT ... FOR UPDATE`): nunca ficam dois convites valendo.
- Desativar prestador também invalida links de redefinição abertos.
- Cabeçalhos: `Referrer-Policy: no-referrer` nas páginas com token (`/convite/...`, `/redefinir-senha`); `nosniff`, `X-Frame-Options: DENY` em todas.
- Risco aceito: o token do convite fica no caminho da URL (`/convite/<token>`), como o de redefinição; vale 1 dia e uma vez só.

## Objetivo 5 — Cliente pede orçamento
- **Login do cliente:** Google (só aparece se `GOOGLE_CLIENT_ID` e `GOOGLE_CLIENT_SECRET` existirem) ou link mágico por e-mail (plugin do Better Auth, token guardado em hash, vale 15 minutos, uso único). O pedido do link passa só pela action do app: limite de 3 por e-mail a cada 15 minutos e 10 por IP por hora, resposta sempre igual, envio depois da resposta.
- **Defesa em duas camadas para o link mágico e o Google nunca virarem dono ou prestador:** (1) o envio do link pula e-mails de dono, prestador e inativos; (2) um hook do banco só cria sessão por senha para dono/prestador e por qualquer outro caminho só para cliente ativo.
- **Cadastro inicial** (nome e telefone) obrigatório antes de qualquer tela do cliente; depois volta para onde ia (`next`, só caminhos internos `/cliente` ou `/orcamento`).
- **Quem pede orçamento:** só cliente (a spec diz "cliente (ou dono)"; dono não tem cadastro de cliente).
- **Cidade do pedido:** escolhida numa lista com as cidades atendidas por algum prestador ativo. Sem nenhuma, a tela avisa que ainda não atendemos.
- **Prazo desejado:** O quanto antes / Em até 1 semana / Em até 1 mês / Sem pressa.
- **Fotos:** até 6 por pedido, só enquanto aberto. O celular reduz antes de enviar; o servidor confere pelo conteúdo que é imagem (JPG, PNG, WebP, HEIC), regrava em JPEG de até 1600px **sem metadados** (tira a localização GPS) e guarda no armazenamento privado só pela chave. Ver foto: rota `/api/fotos/<id>` que confere o papel (dono; cliente do pedido; prestador a quem o pedido cabe) e, com R2, redireciona para URL assinada de 60 segundos. Sem R2 em desenvolvimento, as fotos ficam em `.dev-uploads/` (proibido em produção).
- **Status do pedido** já criado com todos os valores da spec (aberto, pego, visita marcada, orçado, em negociação, fechado, concluído, cancelado).

### Revisão de segurança do objetivo 5 (corrigido)
- Envio de foto: exige o tamanho declarado, lê o corpo contando bytes e para ao passar de 8 MB; no máximo 40 fotos por cliente por hora; o servidor decodifica imagens de até 24 megapixels, uma por vez.
- Criação de pedido: no máximo 10 por cliente por hora.
- Rota das fotos também barra dono/prestador com troca de senha pendente.
- O cadastro e "Meus pedidos" mostram com qual e-mail o cliente entrou (contra alguém fazer a pessoa entrar na conta de outro por um link mágico).

## Objetivo 6 — Prestador vê e pega pedidos
- **Regra de status** (uma só, já com os objetivos 8 e 9): aberto → pego → (visita marcada) → orçado ⇄ em negociação → fechado → concluído. Soltar e recusa do orçamento voltam para "aberto" (fila). O cliente cancela até o fechamento; depois do fechamento o serviço pode ser cancelado (objetivo 9). "Expirado" é do orçamento, não do pedido. Toda mudança é atômica (só muda se o pedido ainda estiver no status esperado) e grava histórico com data e autor.
- **Fila:** filtrada só no servidor pelo prestador da sessão (subsegmentos e cidades dele), mais nova primeiro, 20 por página, sem nome/telefone/e-mail do cliente.
- **Pegar:** a condição "aberto e sem prestador" está no próprio UPDATE; com dois prestadores ao mesmo tempo, um vence e o outro recebe "Esse pedido já foi pego". Depois de pegar, o prestador vê o contato do cliente (com botão do WhatsApp) e o cliente vê o nome e telefone do prestador.
- **Chat:** abre quando um prestador pega; participam o cliente, o prestador que pegou e os donos (aparecem como "Equipe Reforma Rápida Brasil"). Fecha quando o pedido é cancelado. Atualiza sozinho a cada 10 segundos. Até 1000 caracteres, mostrado como texto puro.
- **Avisos:** uma tabela só (serve também ao objetivo 10), no app (menu "Avisos (n)") e por e-mail. Tipos: pedido novo, pego, solto, cancelado, mensagem (+ os dos objetivos 8 a 10). E-mail de mensagem no máximo 1 a cada 15 minutos por conversa. Falha de e-mail não derruba a ação: fica registrada e `retryFailedEmails()` reenvia.
- **Soltar:** só quem pegou; o pedido volta para a fila, o cliente é avisado e os outros prestadores recebem aviso só no app.
- **Cancelar:** só o cliente dono do pedido, até o fechamento, com motivo opcional; o prestador (se houver) é avisado.

### Revisão de segurança do objetivo 6 (corrigido)
- **(ALTA)** O nome do cliente aparecia no histórico do pedido para qualquer prestador da fila. Agora o prestador só vê o próprio nome, o da equipe e o do cliente quando o pedido é dele; os demais aparecem só como "Cliente"/"Prestador". Coberto por teste de unidade e e2e.
- Pegar: no máximo 20 por hora e 15 em andamento por prestador; quem soltou um pedido não pode pegá-lo de novo. Avisos de "pegou"/"soltou" não repetem.
- Chat: no máximo 20 mensagens por minuto por usuário; o aviso de mensagem (e o e-mail) sai no máximo 1 vez a cada 15 minutos por conversa, garantido pela chave única do banco. O prestador novo não lê a conversa do prestador anterior.
- Contato do cliente some para o prestador depois do cancelamento.
- Texto dos avisos (assunto do e-mail) numa linha só; bairro não aceita link.

## Objetivo 7 — Donos acompanham (quebra feita aqui, sem tarefas na spec)
- **Lista de pedidos** (`/donos/pedidos`): todos, inclusive os abertos que ninguém pegou; filtros por status, prestador (ou "sem prestador"), cidade, serviço e período; 25 por página; filtros inválidos na URL são ignorados.
- **Detalhe completo** (`/donos/pedidos/<id>`): informações, fotos, contato do cliente, prestador, chat (os donos podem escrever, como "Equipe Reforma Rápida Brasil"), histórico; visitas, orçamentos, fechamento e avaliação entram com os objetivos 8 a 10. Somente leitura, fora o chat.
- **Pedidos por prestador:** seção na tela de cada prestador, com a média de avaliações (objetivo 10).
- **Painel** (início dos donos): pedidos por status criados no período (padrão: mês atual), valor dos negócios fechados no período e comissão estimada (`COMISSAO_PERCENTUAL`, padrão 15%, informativa).

## Objetivos 8 e 9 — Orçamento e fechamento (quebra feita aqui, sem tarefas na spec)
- **Visita técnica (opcional):** o prestador propõe data e hora; o cliente confirma, recusa ou sugere outro horário (a proposta anterior é substituída); quem não propôs responde. Confirmada, o pedido fica "visita marcada". Qualquer um dos dois pode remarcar (nova proposta) ou cancelar; o outro é avisado. Só antes do orçamento; horário de 30 min a 90 dias à frente.
- **Orçamento:** valor (em centavos), 1 a 5 datas possíveis (de hoje a 12 meses), observação, validade de 1 a 30 dias (padrão 7, vale até o fim do dia). Um novo orçamento substitui o anterior. O cliente vê no pedido e recebe aviso.
- **Cliente decide:** aceitar escolhendo uma das datas (negócio fechado), fazer contraproposta (outro valor e/ou outras datas, com mensagem) ou recusar de vez.
- **Contraproposta:** uma por vez. O prestador aceita (escolhendo a data entre as da contraproposta, ou do orçamento se ela não trouxe datas) e o negócio fecha com o valor proposto; ou recusa, e o orçamento original volta a valer. Também pode mandar um orçamento novo.
- **Recusa do orçamento:** a negociação com aquele prestador acaba, a visita é cancelada, o pedido volta para a fila (outros prestadores avisados no app) e esse prestador não pode pegar o pedido de novo.
- **Validade:** checada no servidor ao aceitar e ao ler; vencido vira "Vencido" e não pode ser aceito; o prestador pode mandar outro.
- **Negócio fechado:** valor e data combinados, um por pedido; os dois recebem aviso. Remarcar: qualquer um muda a data direto e o outro é avisado (fica no histórico). Cancelar: pedido cancelado e o outro avisado.
- **Conclusão:** o prestador marca como feito; o cliente confirma; o pedido fica "concluído" e o cliente recebe um único aviso pedindo a avaliação. Fotos da conclusão não entraram (a spec diz "opcionais").
- **Painel dos donos:** soma dos negócios fechados (agendados ou concluídos) criados no período, com a comissão estimada.

### Revisão de segurança dos objetivos 7 a 9 (corrigido)
- Soltar, cancelar ou recusar encerram a visita e os orçamentos abertos do prestador que saiu; o novo prestador não vê nem confirma a visita do anterior.
- Enviar orçamento e propor visita travam a linha do pedido (`SELECT ... FOR UPDATE`) e conferem de novo status e prestador; falhas no meio desfazem tudo (nada fica meio gravado).
- A validade do orçamento é conferida dentro do próprio UPDATE do aceite.
- No máximo 40 ações de negociação por usuário por hora; avisos de visita, orçamento, contraproposta e remarcação no máximo 1 a cada 10 minutos por pedido e pessoa.
- Remarcar: até 12 meses e não depois que o prestador marcou como feito.
- Soma do painel em bigint (não estoura com valores altos); datas inexistentes (31/02) e ids gigantes na URL são recusados sem erro 500.

## Objetivo 10 — Comentários e avaliações
- **Uma tabela só de avaliações** (as issues 10.1 e 10.3 se sobrepunham): nota 1 a 5 (regra CHECK no banco), comentário opcional até 1000 caracteres, visível por padrão; uma por serviço concluído (restrição única).
- **Quem avalia:** só o cliente do pedido, depois que ele confirmou a conclusão. Ao avaliar, o aviso "deixe sua avaliação" some e o prestador é avisado.
- **Resposta do prestador:** uma por avaliação (restrição única no banco, vale em paralelo), até 1000 caracteres, aparece junto do comentário.
- **Perfil do prestador** (`/perfil/prestador/<id>`, para quem está logado; link no pedido do cliente): média e quantidade só das avaliações visíveis, comentários do mais recente, 10 por página ("Carregar mais"); do autor só o primeiro nome e a data. Os donos veem a média na tela do prestador; o prestador vê as dele em "Avaliações".
- **Moderação** (`/donos/comentarios`): todos os comentários, filtro visíveis/ocultos; ocultar ou reexibir exige motivo (regra no banco também), tudo fica registrado (quem, quando, por quê). Oculto sai da média, da contagem e do perfil.
- **Aviso e lembrete:** ao concluir, um único aviso (app + e-mail) com link para avaliar; um lembrete único depois de `AVALIACAO_LEMBRETE_DIAS` (padrão 3) sem avaliação. O lembrete roda na rota `POST /api/jobs/diarios` (protegida por `JOBS_SECRET`), que também reenvia e-mails que falharam; o dono agenda 1x por dia no Dokploy.

### Revisão final contra a spec (corrigido)
- **Avisos:** todo evento vira aviso no app (nenhum é descartado); o que tem limite é só o e-mail repetido do mesmo tipo, pedido e pessoa (no máximo 1 a cada 10 minutos) nos avisos da negociação.
- **Donos mudam o status (6.1.2):** a equipe pode cancelar um pedido em qualquer ponto antes da conclusão, com motivo obrigatório; cliente e prestador são avisados. As demais mudanças continuam com cliente e prestador.
- **Botão "Pegar pedido" na própria fila (6.4.2):** deu certo, abre o pedido; se outro prestador pegou antes, a mensagem aparece no cartão.
- **Telas de carregando e de erro** nas áreas dos donos, do prestador e do cliente (e uma geral), sem detalhes técnicos.
- **Fotos do serviço feito (9.3):** o prestador pode anexar até 6 fotos (opcionais) enquanto o serviço está agendado; mesmas regras das fotos do pedido (privadas, sem metadados); aparecem separadas no pedido.
- **Limite conhecido:** o login com Google é testado na regra que impede conta Google de virar dono/prestador, mas o caminho completo com o Google (redirecionamento e volta) só dá para conferir com as credenciais reais; fica para o teste do dono em produção.

## Domínio
- **Domínio de produção: `reformarapidabrasil.com.br`** (no lugar de `deformafacil.agendota.com`, que estava na spec). O `www.` redireciona (308) para o domínio principal, para login e cookies valerem num endereço só. Registros DNS e passo a passo em `docs/dns.md`.
- **Marca: "Reforma Rápida Brasil"** (decidido pelo dono junto com o domínio), em todas as telas, e-mails e no remetente; o repositório continua `reforma-facil`.

## Repaginação de UX (pedido do dono, depois dos objetivos 0 a 10)
- **Identidade:** logo e cores da imagem enviada pelo dono (originais em `docs/marca/`): azul-noite, ciano e prata. Nome continua **Reforma Rápida Brasil**, com o slogan **"A solução está a um clique"**. Logo recortada do fundo preto por `scripts/gerar-marca.mjs` (gera `public/marca/logo.png`, `logo-claro.png` e os ícones do app em `src/app/icon.png` e `apple-icon.png`).
- **Tema:** escuro por padrão (cara da marca) com botão para claro (`next-themes`, guardado no navegador). Cores como variáveis em `src/app/globals.css`, conferidas para contraste nos dois temas. Cada serviço tem cor e ícone (`src/components/segment-visual.ts`): Reforma ciano, Limpeza verde, Frete azul, Guincho laranja; segmento novo cai num visual padrão.
- **Fontes:** Montserrat (títulos) e Inter (texto), servidas pelo próprio app (`@fontsource`), sem depender do Google Fonts no build.
- **Navegação:** no celular, topo com logo, sino de avisos e botão "Menu"; barra inferior com 4 atalhos por perfil, tirados do mesmo `MENU_BY_ROLE` do menu (só a lista de quais entram; nada de configuração repetida, como pede o aceite 2.1.3). Cliente: Novo pedido, Meus pedidos, Suporte, Conta. **Suporte** abre o WhatsApp da empresa (`SUPORTE_WHATSAPP`); sem a variável, o item não aparece. "Favoritos" do mockup não entrou (seria funcionalidade nova). No computador, menu fixo na lateral.
- **Página inicial:** landing com chamada, cards de serviço no estilo do mockup, "Como funciona" em 3 passos, faixa de confiança e rodapé.
- **Regras de negócio:** nenhuma mudou. Só foi acrescentado o slug do segmento em algumas consultas (para o ícone). Os botões novos de WhatsApp/Ligar usam o mesmo telefone que já aparecia na tela (o contato do cliente continua só depois que o prestador pega o pedido).

## Marca: De Forma Rápida (atualização)
- **Marca: "De Forma Rápida"** (substitui "Reforma Rápida Brasil"), slogan "A solução está a um clique", logo e cores do mockup do dono. Reforma passa a ser um dos serviços de dentro do app ("Reforma Rápida"), ao lado de Limpeza, Frete e Guincho.
- **Domínio continua `reformarapidabrasil.com.br`** (já comprado). O `www.` redireciona (308) para o domínio principal. DNS em `docs/dns.md`; remetente dos e-mails `De Forma Rápida <nao-responda@reformarapidabrasil.com.br>`.
- O repositório continua `reforma-facil` e o schema do banco continua `reforma_facil` (nome interno, não aparece para ninguém).

## MCP dos donos (pedido do dono, depois da repaginação)
- **O que é:** tudo o que os donos fazem no painel também pode ser feito pelo Claude (claude.ai, app do Claude, celular ou Claude Code), pelo endereço `https://reformarapidabrasil.com.br/api/mcp`. Ferramentas em `src/server/mcp/tools.ts`: painel; pedidos (lista com filtros, detalhe com conversa, visitas, orçamentos, negócio e avaliação, mensagem no chat como equipe e cancelamento pela equipe); segmentos/subsegmentos/perguntas (criar, editar, ordem, desativar/reativar); prestadores (cadastrar, editar, desativar/reativar, cidades, convite com a mensagem pronta do WhatsApp) e moderação de comentários. Fotos não saem (só a quantidade).
- **Nenhuma regra nova:** cada ferramenta chama a mesma função do servidor que a tela dos donos usa. Sem exclusão definitiva, como no painel.
- **Login:** OAuth 2.1 com PKCE pelo próprio app (plugins `jwt`, `@better-auth/mcp` e `@better-auth/cimd` do Better Auth). O Claude se registra sozinho (documento de metadados do cliente ou registro dinâmico) e manda o dono para `/mcp/entrar` (e-mail e senha, **só donos**) e `/mcp/autorizar`. Registrar um cliente não dá acesso a nada: o token só sai depois de um dono entrar e autorizar. O código só volta para os aplicativos do Claude (`claude.ai`, `claude.com`), para o endereço exato de retorno dos conectores do ChatGPT (`https://chatgpt.com/connector_platform_oauth_redirect`, liberado a pedido do dono para o sócio usar o ChatGPT) ou para o próprio computador (Claude Code), e a tela de autorização mostra para onde vai (`src/server/mcp/redirects.ts`). Assim um site que se registre com o nome "Claude" não recebe token de dono nem usa o site como redirecionador.
- **Token:** JWT de 1 hora (renovável por 30 dias), ligado ao endereço `/api/mcp` (não vale em outro lugar). A cada chamada, `/api/mcp` confere no banco que o dono do token é **dono, está ativo, não tem troca de senha pendente e não desconectou o aplicativo** (senão 403, na hora). Limite de 120 chamadas por minuto por dono.
- **Dados pessoais:** telefone e e-mail do cliente e CPF/CNPJ do prestador **não saem** pelo MCP (o que sai vai para o Claude). O detalhe do pedido mostra só o nome do cliente, bairro e cidade.
- **Desconectar:** em **Minha conta** do painel, "Desconectar o Claude" apaga autorização e tokens e corta o acesso na hora. Trocar ou redefinir a senha também desconecta.
- **Log:** toda ferramenta que altera dados grava em `acao_mcp` quem fez, qual ferramenta, os argumentos (CPF/CNPJ e telefone mascarados), o resultado e quando. As que alteram vêm marcadas como "altera dados" (e as que desativam/cancelam como destrutivas); quem decide pedir confirmação é o aplicativo do Claude.
- **Rotas do Better Auth fechadas:** gestão de clientes e consentimentos OAuth pelo navegador (`/oauth2/create-client`, `/oauth2/get-consents` etc.) e o `/token` do plugin jwt ficam desligados (`DISABLED_AUTH_PATHS`).
- Os tokens ficam ligados ao `BETTER_AUTH_URL`: o endereço do MCP é sempre `BETTER_AUTH_URL` + `/api/mcp`. Trocar o domínio exige reconectar o Claude.

## Objetivos 16 e 17 (senha do cliente, pedido sem login, plano de pagamento)
- **Cliente pode ter senha (decisão do dono, 12/12/2026).** Google e link mágico continuam. O e-mail é confirmado depois, por link de uso único, sem travar o app; só aparece um aviso discreto com reenvio limitado.
- **Sem vincular contas por e-mail não confirmado** (`accountLinking` e cadastro público seguem desligados). Quando o link mágico confirma uma conta que estava não confirmada e tinha senha, a senha, as sessões e os tokens pendentes são apagados (quem criou a conta com o e-mail de outra pessoa perde o acesso).
- **Redefinir senha prova a posse do e-mail:** cria a senha de cliente que ainda não tem e marca o e-mail como confirmado.
- **Pedido sem login:** fotos temporárias presas a um cookie httpOnly de rascunho (só o hash no banco), apagadas pela tarefa diária quando vencem.
- **Pagamento (decisões do dono, 11/12/2026):** calção = Entrada; sem limite de entrada; cliente pode contrapropor o plano; prestador marca a parcela como paga; aprovação de etapa opcional por segmento (só donos); concluir com parcela em aberto só avisa.
- **Lacunas da main:** a main só vai até o objetivo 11 (MCP) mais o HSTS; **não tem os objetivos 12 a 15**. Também **não existe canal de push**: os avisos novos saem no app (sininho) e por e-mail. O MCP dos donos não mostra plano, parcelas nem etapas.
- **Marca:** os textos novos seguem "De Forma Rápida", como já está no código.
- **Migrations novas para aplicar em produção (nesta ordem):** `20261212100000_confirmacao_email`, `20261212100100_rascunho_pedido`, `20261212100200_plano_pagamento`, `20261212100300_parcelas_e_etapas`. Foram escritas à mão a partir do `prisma migrate diff` (sem banco local na sessão): conferir com `npm run db:migrate` num banco local antes de publicar.
- **Plano de pagamento:** Entrada só na primeira posição, conclusão só na última (uma só), parcelas do meio com data de hoje a 12 meses; de 1 a 12 parcelas; soma igual ao valor. Orçamento antigo sem plano vale "à vista na conclusão". O plano é copiado para `negocio_parcela` no fechamento (se a soma não bate com o valor fechado, vale à vista) e nenhuma função altera valor ou tipo depois.
- **Parcelas:** a Entrada nasce liberada. Com "exigir aprovação" ligada no segmento, a aprovação da etapa pelo cliente libera a parcela ligada; sem a exigência, o prestador libera. O prestador marca como paga; cliente e donos só leem. Concluir com Entrada ou parcela do meio em aberto só avisa (a parcela da conclusão não conta, porque é paga junto com o fim do serviço).
- **Etapas da obra:** fotos privadas, servidas por `/api/fotos/[id]` (papel e vínculo com o pedido, URL assinada de 60 segundos no R2). Até 6 por etapa.
- **Link mágico e conta não confirmada:** o próprio Better Auth já apaga contas (inclusive a senha) e sessões de uma conta não confirmada quando o dono do e-mail entra pelo link; o app acrescentou a limpeza dos links pendentes (redefinição e confirmação).
