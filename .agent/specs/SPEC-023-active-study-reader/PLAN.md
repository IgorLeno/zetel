# Plano: Leitor de estudo ativo

## Arquitetura
Ver `SPEC.md` e o desenho. Em divergência: SPEC, depois desenho, depois plano
detalhado.

## Etapas de implementacao
Plano detalhado: `docs/superpowers/plans/2026-12-29-estudo-ativo-entrega-1.md`.

1. 001–004: ler Markdown e PDF com a faixa. Portão humano no fim da 003.
2. 005: guardar a posição.
3. 006–007: roteiro, validador e visual.
4. 008–010: respostas, janela e Retomar.
5. 011–012: conceitos, notas e chat.
6. 013: material real, documentação e aceite.

Cada tarefa é feita por um agente novo e revisada por outro antes do fechamento.

## Interfaces e dados
- Rotas novas sob `/api/zetels/[id]/reader/[fileId]/`.
- Migration `013_study_reader.sql`: `reading_progress` e `study_answers`.
- Vault: `zetels/<slug>/roteiros/<material>/`, somente leitura para o app.
- Cookie `zetel-reader-prefs`.
- `ChatPanel` e `NoteCard` ganham só propriedades opcionais.
- Dependência de desenvolvimento nova: `tsx`, para `pnpm roteiro:check`.

## Estrategia de testes
RED primeiro. Unit para regras puras, integração para rotas e banco, E2E offline
em `e2e/curator` para medição de linhas e fluxo. Sem E2E live.

## Rollout e rollback
Aditivo. Reverter = remover a entrada **Ler**; as tabelas novas podem ficar sem
uso.

## Verificacao
Gates do perfil de cada tarefa, `pnpm test:e2e:curator` nas tarefas de tela e
aceite do Igor na 013.
