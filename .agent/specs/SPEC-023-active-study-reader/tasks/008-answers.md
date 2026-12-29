---
id: "008"
title: "Respostas e avaliação no servidor"
status: DRAFT
blocked_by: ["007"]
writer: null
reviewer: null
commit: null
push: null
review_result: pending
handoff: null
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
