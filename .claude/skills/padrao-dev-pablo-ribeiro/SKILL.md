---
name: padrao-dev-pablo-ribeiro
description: Padrão de desenvolvimento da Pablo Ribeiro Desenvolvimento de Software LTDA. Use ao planejar, escrever, corrigir, revisar, fazer commit ou abrir pull request em qualquer SaaS da empresa (Campeonato Fácil, Agendota, Cobra Fácil, Reforma Fácil), principalmente em integrações com provedores externos como pagamento, e-mail ou WhatsApp.
---

# Padrão de desenvolvimento da empresa

Todo SaaS da empresa é construído do mesmo jeito: código limpo, núcleo isolado dos provedores, teste antes do código, segurança desde o começo e nada dito como pronto sem prova.

## Fluxo de cada tarefa

Copie esta lista e marque cada item:

- [ ] 1. Entender o pedido. Dúvida de regra de negócio vira pergunta ao Pablo, nunca suposição.
- [ ] 2. Escrever um plano curto: arquivos que mudam, teste de cada parte, o que fica de fora.
- [ ] 3. Para cada parte: teste falhando, código mínimo, teste passando, refatorar.
- [ ] 4. Rodar testes, lint, checagem de tipos e build. Ler a saída.
- [ ] 5. Revisar o próprio diff com a lista de revisão abaixo.
- [ ] 6. Commit no padrão e pull request com o modelo abaixo.
- [ ] 7. Responder em três linhas: o que mudou, como foi testado, o que ficou pendente.

## Clean code

- Nomes dizem a intenção, em português do domínio: `cobrancaVencida`, não `flag2`.
- Funções pequenas, com uma responsabilidade. Mais de ~30 linhas ou mais de 3 níveis de `if`: quebre.
- Sem número mágico: use constante com nome (`TOLERANCIA_PADRAO_DIAS = 5`).
- Comentário explica o porquê, nunca o quê. Código comentado e TODO velho saem.
- Erro nunca é engolido: trate, registre ou propague com contexto.
- Nada de funcionalidade "para o futuro" (YAGNI). Faça o que o pedido pede.
- Duplicou a mesma regra três vezes: extraia. Duas vezes ainda pode ficar.
- Siga o estilo e o formatador do projeto. Mudança só de estilo vai em commit separado.

## Arquitetura: núcleo e provedores

- O núcleo (regras de negócio) nunca importa um provedor externo. Ele conhece só uma interface.
- Cada provedor (Asaas, InfinitePay, Mercado Pago, e-mail, WhatsApp) é um adaptador que implementa essa interface (Adapter).
- Qual adaptador usar é escolhido em tempo de execução por um registro (Strategy).
- Provedor novo = adaptador + entrada no registro + passar na suíte de testes de contrato. Nenhuma linha do núcleo muda.
- Dados vindos do provedor são convertidos para os tipos do núcleo dentro do adaptador.

~~~ts
// providers/types.ts
export interface ProvedorPagamento {
  criarCobranca(dados: NovaCobranca): Promise<Cobranca>;
  consultarCobranca(id: string): Promise<Cobranca>;
}

// providers/registry.ts
const provedores: Record<string, ProvedorPagamento> = {
  asaas: new AdaptadorAsaas(config.asaas),
  infinitepay: new AdaptadorInfinitePay(config.infinitepay),
};
export const provedor = (nome: string) =>
  provedores[nome] ?? falhar(`provedor desconhecido: ${nome}`);

// test/contract/provedor.contract.ts: todo adaptador roda esta mesma suíte
~~~

## Testes

- Teste antes do código. Se o teste passou de primeira, ele não prova nada: ajuste até vê-lo falhar.
- Bug corrigido = primeiro um teste que reproduz o bug.
- Toda integração tem teste de contrato que todo adaptador precisa passar.
- Teste nunca chama provedor real nem move dinheiro. Use sandbox ou dublê.
- Fixtures sem dado real: nada de CPF, CNPJ, cartão, chave ou e-mail de verdade.
- Nunca pule, desligue ou apague teste para o CI ficar verde.

## Segurança (OWASP Top 10:2025)

- Acesso: toda consulta filtra pelo dono (SaaS, estabelecimento, usuário). Testar o acesso de um cliente ao dado de outro.
- Segredos só em variável de ambiente. `.env.example` só com os nomes. Nunca em código, log, teste ou commit.
- Toda entrada (API e webhook) é validada com schema (Zod, Bean Validation, FluentValidation).
- SQL sempre parametrizado ou pelo ORM. Nunca concatenar texto do usuário.
- Webhook: conferir assinatura ou token e tratar com idempotência (o mesmo evento duas vezes não cobra duas vezes).
- Credenciais de terceiros guardadas criptografadas (AES-256-GCM).
- Dependências com versão fixa e lockfile no Git; rodar a auditoria do gerenciador antes do PR.
- Logs estruturados, sem dado pessoal (LGPD). Ação sensível vai para o log de auditoria: quem, quando, o quê.
- Em erro inesperado, falhar fechado: negar acesso, não liberar.

## Pronto para nuvem (12-Factor)

- Configuração no ambiente, validada na subida; faltou variável, o serviço não sobe.
- Processo sem estado: sessão e fila no banco ou no cache, nunca na memória.
- Logs em stdout, um evento por linha, com id da requisição.
- Roda com `docker compose` igual em desenvolvimento e produção.
- Desligamento limpo: termina o que está fazendo antes de parar.

## Depuração

1. Reproduzir o erro com um teste ou comando.
2. Achar a causa raiz lendo o código e os logs, antes de mudar qualquer coisa.
3. Corrigir a causa, não o sintoma.
4. Três tentativas sem sucesso: parar e rever a hipótese com o Pablo.

## Commits

Conventional Commits, mensagem em português:

~~~text
<tipo>(<escopo>): <o que muda, no imperativo>

feat(cobranca): gera link de pagamento no Asaas
fix(webhook): ignora evento repetido do Asaas
feat(etapa-3)!: troca o formato do aviso aos SaaS
~~~

Tipos: `feat`, `fix`, `refactor`, `test`, `docs`, `chore`, `ci`, `perf`. Mudança que quebra quem usa: `!` no tipo ou rodapé `BREAKING CHANGE:`. Um commit, um assunto.

## Pull request

- Título no mesmo formato do commit.
- Corpo: **Antes:** o que acontecia. **Depois:** o que acontece agora. **Como:** a mudança em poucas linhas. **Testes:** o que rodou e o resultado.
- PR pequeno: uma funcionalidade ou uma correção.

## Lista de revisão

- [ ] Faz o que o pedido pediu, e só isso?
- [ ] Casos de borda e concorrência tratados?
- [ ] Algo mais complexo do que precisa?
- [ ] Testes falham se o código quebrar?
- [ ] Nomes claros e comentários só de porquê?
- [ ] Núcleo continua sem importar provedor?
- [ ] Nenhum segredo ou dado pessoal no diff?
- [ ] Documentação e `.env.example` atualizados?

## Antes de dizer "pronto"

Só diga pronto, corrigido ou passando depois de rodar o comando e ler a saída nesta mesma resposta. Sem a saída, diga o que falta rodar.

| Pensamento | Realidade |
|---|---|
| "Deve funcionar" | Rode e mostre. |
| "É só uma linha" | Uma linha quebra produção. Teste. |
| "Depois eu escrevo o teste" | Teste depois prova só o que o código já faz. |
| "O CI está vermelho por outro motivo" | Confirme o motivo antes de seguir. |

## Nunca sem o Pablo pedir

- Publicar em produção.
- Usar chave de produção ou fazer cobrança real.
- Apagar dados, reescrever histórico do Git ou forçar push.
