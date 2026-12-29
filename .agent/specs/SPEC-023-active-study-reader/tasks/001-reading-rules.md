---
id: "001"
title: "Regras de leitura"
status: SESSION_CLOSED
blocked_by: []
writer: null
reviewer: null
commit: 071707a
push: null
review_result: PASS
handoff: .agent/specs/SPEC-023-active-study-reader/handoffs/001-reading-rules-071707a.md
execution_profile: STANDARD
profile_justification: "Funcoes puras novas com testes unitarios; sem I/O, banco ou seguranca."
validation: PASS
validated_at: "2026-12-29T20:25:57.702Z"
---

## Objetivo
Portar do BookTrack o ritmo, a faixa e a rolagem, e agrupar palavras em linhas.

Passos, interfaces e valores exatos: "Tarefa 1" de `docs/superpowers/plans/2026-12-29-estudo-ativo-entrega-1.md`, junto com
"Global Constraints" e "Review Focus" do mesmo arquivo.

## Perfil planejado
`STANDARD`, uma revisão.

## Criterios de aceitacao
- Os valores dos testes do BookTrack são iguais no Zetel.
- Bloco atômico fica ao menos 4 s; parágrafo novo acrescenta 0,45 s.

## Testes
Os testes listados na "Tarefa 1" do plano, escritos antes do código.
OpenRouter sempre simulada.

## Gates
STANDARD: focados, `pnpm typecheck`, `git diff --check`; `pnpm test:ci` quando tocar código compartilhado.

## Escopo
Somente os arquivos listados em "Files" da "Tarefa 1".

## Riscos
Recuo e espaçamento enganarem a detecção de parágrafo no PDF → testes com os limites do plano.
