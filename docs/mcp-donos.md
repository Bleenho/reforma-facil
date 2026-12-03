# Conectar o Claude ao painel dos donos (MCP)

Com o conector, o dono pede pelo Claude o que faria no painel, por exemplo:
- "Quais pedidos abertos ninguém pegou ainda?"
- "Como foi o mês? Quanto fechamos?"
- "Cria o subsegmento Gesso dentro de Reforma, com a pergunta 'Qual a área em m²?' (número, obrigatória)."
- "Cadastra o prestador João Silva, joao@exemplo.com, (11) 98888-7777, CPF 529.982.247-25, em Pintura, atendendo Campinas/SP, e gera o convite."
- "Oculta o comentário 12, motivo: linguagem ofensiva."

As ferramentas que alteram dados vêm marcadas como tal, e o Claude normalmente pede confirmação antes de usá-las (quem decide é o aplicativo do Claude). Cada alteração fica registrada com o nome do dono.

## No claude.ai (computador ou celular)
1. Abra **Configurações → Conectores** e clique em **Adicionar conector personalizado**.
2. Nome: `De Forma Rápida`. URL: `https://reformarapidabrasil.com.br/api/mcp`. Clique em **Adicionar**.
3. Clique em **Conectar**. Abre a tela do site: entre com o **seu e-mail e senha de dono** e clique em **Autorizar**.
4. Pronto. Numa conversa, ative o conector "De Forma Rápida" no menu de ferramentas.

Cada dono conecta com a própria conta. Tudo o que for alterado fica registrado com o nome de quem fez.

## No ChatGPT
Precisa de um plano do ChatGPT que permita conectores próprios (modo desenvolvedor, por exemplo Plus, Pro ou Business).
1. Em **Configurações → Aplicativos e conectores → Avançado**, ligue o **Modo desenvolvedor**.
2. Clique em **Criar** (novo conector). Nome: `De Forma Rápida`. URL do servidor MCP: `https://reformarapidabrasil.com.br/api/mcp`. Autenticação: **OAuth**. Marque que confia no aplicativo e clique em **Criar**.
3. Abre a tela do site: entre com o **seu e-mail e senha de dono** e clique em **Autorizar** (a tela deve mostrar "O acesso vai para chatgpt.com").
4. Numa conversa, escolha o conector "De Forma Rápida" no botão **+**.

O ChatGPT pode não pedir confirmação antes de cada alteração. Confira o que vai pedir, principalmente cancelar pedido e desativar prestador.

## No Claude Code
```
claude mcp add --transport http de-forma-rapida https://reformarapidabrasil.com.br/api/mcp
```
Depois, dentro do Claude Code, rode `/mcp`, escolha `de-forma-rapida` e autentique (abre a mesma tela de login).

## Desconectar
No painel, em **Minha conta → Claude conectado → Desconectar o Claude**: o acesso para na hora. Trocar ou redefinir a senha também desconecta. Para tirar o conector do Claude: **Configurações → Conectores → De Forma Rápida → Remover** (no ChatGPT, em Aplicativos e conectores).

## O que não sai pelo MCP
Telefone e e-mail dos clientes e CPF/CNPJ dos prestadores. Fotos também não (só a quantidade). A conversa do pedido sai como está escrita.

## Segurança
O código de acesso só volta para o claude.ai, claude.com, o endereço de conectores do chatgpt.com ou para o próprio computador (Claude Code). A tela de autorização mostra para onde o acesso vai: se não for o aplicativo que você está conectando, clique em **Recusar**. Donos com troca de senha pendente precisam trocar a senha no site antes de conectar.
