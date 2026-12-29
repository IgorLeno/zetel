---
id: "013"
title: "Material real e aceite"
status: DRAFT
blocked_by: ["010", "011", "012"]
writer: null
reviewer: null
commit: null
push: null
review_result: pending
handoff: null
---

## Objetivo
Produzir o roteiro de um material real e validar a entrega com o Igor.

Passos, interfaces e valores exatos: "Tarefa 13" de `docs/superpowers/plans/2026-12-29-estudo-ativo-entrega-1.md`, junto com
"Global Constraints" e "Review Focus" do mesmo arquivo.

## Perfil planejado
`FULL`, duas revisões.

## Criterios de aceitacao
- Os cinco itens de "Pronto quando" da entrega 1 passam.
- `pnpm roteiro:check` sem erro e sem trecho perdido.
- Visão e arquitetura atualizadas.

## Testes
Os testes listados na "Tarefa 13" do plano, escritos antes do código.
OpenRouter sempre simulada.

## Gates
FULL: `pnpm build`, `pnpm test:ci`, `pnpm test:coverage`, `pnpm typecheck`, `git diff --check`.

## Escopo
Somente os arquivos listados em "Files" da "Tarefa 13".

## Riscos
Produção lenta → registrar o tempo para o guia da entrega 3.
