---
id: "012"
title: "Chat embaixo do visual"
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
Manter o chat embaixo do visual, ciente do trecho atual.

Passos, interfaces e valores exatos: "Tarefa 12" de `docs/superpowers/plans/2026-12-29-estudo-ativo-entrega-1.md`, junto com
"Global Constraints" e "Review Focus" do mesmo arquivo.

## Perfil planejado
`STANDARD`, uma revisão.

## Criterios de aceitacao
- Escrever ou falar pausa a leitura.
- O trecho é conferido no servidor.
- Sem trecho, o prompt atual não muda.

## Testes
Os testes listados na "Tarefa 12" do plano, escritos antes do código.
OpenRouter sempre simulada.

## Gates
STANDARD: focados, `pnpm typecheck`, `git diff --check`; `pnpm test:ci` quando tocar código compartilhado.

## Escopo
Somente os arquivos listados em "Files" da "Tarefa 12".

## Riscos
`ChatPanel` é grande e frágil → só três propriedades opcionais.
