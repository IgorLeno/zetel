---
id: "003"
title: "Ler Markdown na tela"
status: SESSION_CLOSED
blocked_by: ["001", "002"]
writer: null
reviewer: null
commit: ea0fbb7
push: null
review_result: PASS
handoff: .agent/specs/SPEC-023-active-study-reader/handoffs/003-markdown-reader-ea0fbb7.md
execution_profile: STANDARD
profile_justification: "Tela nova sobre rota ja revisada, com E2E offline; sem banco nem rota nova."
validation: PASS
validated_at: "2026-12-29T21:33:13.946Z"
---

## Objetivo
Ler Markdown na tela com faixa, ritmo, atalhos e preferências.

Passos, interfaces e valores exatos: "Tarefa 3" de `docs/superpowers/plans/2026-12-29-estudo-ativo-entrega-1.md`, junto com
"Global Constraints" e "Review Focus" do mesmo arquivo.

## Perfil planejado
`STANDARD`, uma revisão.

## Criterios de aceitacao
- A faixa acompanha as linhas com fórmula, tabela, código e lista.
- Zoom ou largura nova mantém a mesma palavra.
- Igor confirma o alinhamento num Markdown real antes da tarefa 004.

## Testes
Os testes listados na "Tarefa 3" do plano, escritos antes do código.
OpenRouter sempre simulada.

## Gates
STANDARD: focados, `pnpm typecheck`, `git diff --check`; `pnpm test:ci` quando tocar código compartilhado.

## Escopo
Somente os arquivos listados em "Files" da "Tarefa 3".

## Riscos
Medição de linhas falhar em material real → portão: parar e levar ao Igor.
