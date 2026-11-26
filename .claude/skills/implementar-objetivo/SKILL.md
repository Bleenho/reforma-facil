---
name: implementar-objetivo
description: Implementa um objetivo inteiro da docs/SPEC.md (ex.: /implementar-objetivo 5), tarefa por tarefa, com testes, revisão e PR.
disable-model-invocation: true
argument-hint: "<número do objetivo>"
---
Objetivo a implementar: $ARGUMENTS (seção "OBJETIVO $ARGUMENTS" de `docs/SPEC.md`).

1. Leia a seção do objetivo e as seções 3, 4 e 6 da spec. Confira se os objetivos anteriores de que ele depende já estão no `main`. Se faltar algo, pare e diga o que falta.
2. Crie a branch `feat/obj-<NN>-<nome-curto>` a partir do `main` atualizado.
3. Se o objetivo tiver issue "sem tarefas" ou só com escopo sugerido, escreva primeiro a quebra em tarefas com "Fazer" e "Aceite" no mesmo padrão da spec, mostre ao dono e espere o ok antes de codar.
4. Siga a ordem das tarefas da spec. Em cada uma: escreva o teste que prova o aceite, implemente, rode o teste e o typecheck, e faça um commit `feat(obj-NN): <tarefa>`.
5. Ao final, rode `npm run typecheck`, `npm run lint`, `npm run test` e, se houver tela nova, `npm run test:e2e`. Guarde as saídas.
6. Peça ao `spec-reviewer` e ao `security-reviewer` a revisão do diff. Corrija o que for `FALTA`, `SEM TESTE`, `DIVERGE` e achados `ALTA`. Achado `MÉDIA` que você não corrigir vai listado no PR com o motivo.
7. Abra o PR com: o que foi feito por tarefa, os comandos rodados e as saídas, o que ficou para o dono (variáveis, configuração, migration em produção) e os pontos em aberto. Não faça merge nem publique.
