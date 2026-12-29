---
id: "002"
title: "Texto do material no servidor"
status: SESSION_CLOSED
blocked_by: []
writer: null
reviewer: null
commit: 1659bfb
push: null
review_result: PASS
handoff: .agent/specs/SPEC-023-active-study-reader/handoffs/002-reader-source-1659bfb.md
execution_profile: FULL
profile_justification: "HTML da fonte entra na pagina do app e rota nova serve arquivos do vault."
validation: PASS
validated_at: "2026-12-29T20:43:44.436Z"
---

## Objetivo
Entregar o material em páginas de PDF ou seções de Markdown, com HTML sanitizado.

Passos, interfaces e valores exatos: "Tarefa 2" de `docs/superpowers/plans/2026-12-29-estudo-ativo-entrega-1.md`, junto com
"Global Constraints" e "Review Focus" do mesmo arquivo.

## Perfil planejado
`FULL`, duas revisões.

## Criterios de aceitacao
- Anchors do Markdown iguais aos de `zetel_pages`.
- HTML hostil não chega à página; imagem externa segue bloqueada.
- Arquivo alheio, inexistente ou na lixeira dá o mesmo 404.

## Testes
Os testes listados na "Tarefa 2" do plano, escritos antes do código.
OpenRouter sempre simulada.

## Gates
FULL: `pnpm build`, `pnpm test:ci`, `pnpm test:coverage`, `pnpm typecheck`, `git diff --check`.

## Escopo
Somente os arquivos listados em "Files" da "Tarefa 2".

## Riscos
HTML da fonte passa a viver na origem do app → sanitização existente e testes hostis.
