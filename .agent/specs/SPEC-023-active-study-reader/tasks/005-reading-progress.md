---
id: "005"
title: "Guardar onde parou"
status: SESSION_CLOSED
blocked_by: ["004"]
writer: null
reviewer: null
commit: cf61839
push: null
review_result: PASS
handoff: .agent/specs/SPEC-023-active-study-reader/handoffs/005-reading-progress-cf61839.md
execution_profile: FULL
profile_justification: "Migration nova com tabelas de progresso e respostas; rota de escrita."
validation: PASS
validated_at: "2026-12-30T16:25:11.097Z"
---

## Objetivo
Guardar e restaurar a posição e os trechos lidos.

Passos, interfaces e valores exatos: "Tarefa 5" de `docs/superpowers/plans/2026-12-29-estudo-ativo-entrega-1.md`, junto com
"Global Constraints" e "Review Focus" do mesmo arquivo.

## Perfil planejado
`FULL`, duas revisões.

## Criterios de aceitacao
- Recarregar volta à mesma palavra.
- Fonte alterada abre no começo com aviso.
- Migration 013 preserva os dados existentes.

## Testes
Os testes listados na "Tarefa 5" do plano, escritos antes do código.
OpenRouter sempre simulada.

## Gates
FULL: `pnpm build`, `pnpm test:ci`, `pnpm test:coverage`, `pnpm typecheck`, `git diff --check`.

## Escopo
Somente os arquivos listados em "Files" da "Tarefa 5".

## Riscos
Migration no banco real → só cria tabelas; teste sobre banco na versão 012.
