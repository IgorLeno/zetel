---
id: "008"
title: "Respostas e avaliação no servidor"
status: SESSION_CLOSED
blocked_by: ["007"]
writer: null
reviewer: null
commit: a3f5805
push: null
review_result: PASS
handoff: .agent/specs/SPEC-023-active-study-reader/handoffs/008-answers-a3f5805.md
execution_profile: STANDARD
profile_justification: "Avaliacao e gravacao em tabela que ja existe, sem migration; perfil planejado."
validation: PASS
validated_at: "2026-12-30T17:59:20.665Z"
---

## Objetivo
Avaliar e guardar respostas, e decidir quando um conceito volta.

Passos, interfaces e valores exatos: "Tarefa 8" de `docs/superpowers/plans/2026-12-29-estudo-ativo-entrega-1.md`, junto com
"Global Constraints" e "Review Focus" do mesmo arquivo.

## Perfil planejado
`STANDARD`, uma revisão.

## Criterios de aceitacao
- Falha da IA permite autoavaliação.
- Clique duplo gera uma avaliação e uma linha.
- Conceito em aberto volta uma vez, após duas interrupções ou no fim.

## Testes
Os testes listados na "Tarefa 8" do plano, escritos antes do código.
OpenRouter sempre simulada.

## Gates
STANDARD: focados, `pnpm typecheck`, `git diff --check`; `pnpm test:ci` quando tocar código compartilhado.

## Escopo
Somente os arquivos listados em "Files" da "Tarefa 8".

## Riscos
Avaliação injusta → o Igor vê a referência e pode trocar o resultado.
