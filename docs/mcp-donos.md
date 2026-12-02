# Conectar o Claude ao painel dos donos (MCP)

Com o conector, o dono pede pelo Claude o que faria no painel, por exemplo:
- "Quais pedidos abertos ninguém pegou ainda?"
- "Como foi o mês? Quanto fechamos?"
- "Cria o subsegmento Gesso dentro de Reforma, com a pergunta 'Qual a área em m²?' (número, obrigatória)."
- "Cadastra o prestador João Silva, joao@exemplo.com, (11) 98888-7777, CPF 529.982.247-25, em Pintura, atendendo Campinas/SP, e gera o convite."
- "Oculta o comentário 12, motivo: linguagem ofensiva."

Antes de alterar qualquer coisa, o Claude mostra o que vai fazer e pede confirmação.

## No claude.ai (computador ou celular)
1. Abra **Configurações → Conectores** e clique em **Adicionar conector personalizado**.
2. Nome: `De Forma Rápida`. URL: `https://reformarapidabrasil.com.br/api/mcp`. Clique em **Adicionar**.
3. Clique em **Conectar**. Abre a tela do site: entre com o **seu e-mail e senha de dono** e clique em **Autorizar**.
4. Pronto. Numa conversa, ative o conector "De Forma Rápida" no menu de ferramentas.

Cada dono conecta com a própria conta. Tudo o que for alterado fica registrado com o nome de quem fez.

## No Claude Code
```
claude mcp add --transport http de-forma-rapida https://reformarapidabrasil.com.br/api/mcp
```
Depois, dentro do Claude Code, rode `/mcp`, escolha `de-forma-rapida` e autentique (abre a mesma tela de login).

## Desconectar
No claude.ai: **Configurações → Conectores → De Forma Rápida → Desconectar**. Se um dono for desativado no banco, o acesso dele pelo MCP para na hora.

## O que não sai pelo MCP
Telefone e e-mail dos clientes e CPF/CNPJ dos prestadores. Fotos também não (só a quantidade).
