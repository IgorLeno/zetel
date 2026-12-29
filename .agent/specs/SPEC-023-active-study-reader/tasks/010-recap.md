---
id: "010"
title: "Retomar"
status: DRAFT
blocked_by: ["009"]
writer: null
reviewer: null
commit: null
push: null
review_result: pending
handoff: null
---

## Objetivo
Retomar o estudo com posição, pendências e resumo sob pedido.

Passos, interfaces e valores exatos: "Tarefa 10" de `docs/superpowers/plans/2026-12-29-estudo-ativo-entrega-1.md`, junto com
"Global Constraints" e "Review Focus" do mesmo arquivo.

## Perfil planejado
`STANDARD`, uma revisão.

## Criterios de aceitacao
- Abrir com progresso mostra Retomar sem chamar a IA.
- O resumo usa só texto lido.
- Pendências podem ser revistas em sequência.

## Testes
Os testes listados na "Tarefa 10" do plano, escritos antes do código.
OpenRouter sempre simulada.

## Gates
STANDARD: focados, `pnpm typecheck`, `git diff --check`; `pnpm test:ci` quando tocar código compartilhado.

## Escopo
Somente os arquivos listados em "Files" da "Tarefa 10".

## Riscos
Resumo citar o que não foi lido → o prompt só recebe os trechos percorridos.
