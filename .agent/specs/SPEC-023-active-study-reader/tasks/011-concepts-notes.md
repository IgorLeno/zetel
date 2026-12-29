---
id: "011"
title: "Salvar conceito e nota"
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
Salvar conceito e nota a partir da janela, com confirmação.

Passos, interfaces e valores exatos: "Tarefa 11" de `docs/superpowers/plans/2026-12-29-estudo-ativo-entrega-1.md`, junto com
"Global Constraints" e "Review Focus" do mesmo arquivo.

## Perfil planejado
`STANDARD`, uma revisão.

## Criterios de aceitacao
- Curta e Longa entram com origem visível.
- Conceito existente recebe nova entrada sem perder conteúdo.
- A origem é montada no servidor.

## Testes
Os testes listados na "Tarefa 11" do plano, escritos antes do código.
OpenRouter sempre simulada.

## Gates
STANDARD: focados, `pnpm typecheck`, `git diff --check`; `pnpm test:ci` quando tocar código compartilhado.

## Escopo
Somente os arquivos listados em "Files" da "Tarefa 11".

## Riscos
Mudar conceitos do chat e do relatório → testes de saída idêntica.
